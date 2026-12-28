/** @param {Parameters<typeof import("./applicationState.d.ts").createApplicationStateModule>[0]} dependencies
 * @returns {ReturnType<typeof import("./applicationState.d.ts").createApplicationStateModule>} */
export function createApplicationStateModule({
  diagnostics,
  reconcileMetricsSnapshot,
  reconcileMetricsEvent,
  mutationResources,
  lifecycleEvents,
  queryClient,
  queryKeys,
  stateReconciler,
  validTaskSnapshot,
  operationCoordinator,
  resourceInvalidation,
  refreshResources = (keys, afterCancel = () => {}) =>
    Promise.all(
      keys.map(async (key) => {
        const filter = resourceInvalidation(key);
        await queryClient.cancelQueries(filter);
        afterCancel();
        await queryClient.invalidateQueries(filter);
      }),
    ),
}) {
  const recover = (keys, afterCancel = undefined) => {
    diagnostics?.record("refresh-request", {
      reason: "backend-event",
      count: keys.length,
    });
    return refreshResources(keys, afterCancel);
  };
  stateReconciler.onEpochChange(() => {
    operationCoordinator.clear();
    // Reset cached data as well as watermarks; mounted queries refetch immediately.
    void queryClient.resetQueries();
  });

  const captureStateRequest = (signal) => stateReconciler.capture(signal);
  const validProcessInfo = (info) =>
    info === null ||
    (info &&
      typeof info === "object" &&
      !Array.isArray(info) &&
      Number.isInteger(info.pid) &&
      Number.isFinite(info.cpu_percent) &&
      Number.isFinite(info.memory_mb) &&
      typeof info.uptime === "string");
  function reconcileMonitorSnapshot(data, name, ticket) {
    if (!validProcessInfo(data?.process_info))
      throw new Error("Invalid monitor response");
    return stateReconciler.accept(["monitor", name], data, {
      source: "http",
      ticket,
    }).value;
  }
  function reconcileServerSnapshot(data, ticket) {
    if (
      !Array.isArray(data?.servers) ||
      !data.servers.every(
        (server) =>
          typeof server?.name === "string" &&
          server.name.length > 0 &&
          (!Array.isArray(server.players) ||
            server.players.every(
              (player) =>
                typeof player?.name === "string" &&
                typeof player?.xuid === "string",
            )),
      )
    )
      throw new Error("Invalid fleet response");
    const selected = stateReconciler.accept(["fleet"], data, {
      source: "http",
      ticket,
    });
    if (selected.accepted)
      for (const server of data.servers) {
        /** @type {import("./contracts.js").ReconcileOptions<any>} */
        const options = {
          source: "http",
          ticket,
          revision: server.revision ?? data.revision,
          epoch: server.epoch ?? data.epoch,
        };
        stateReconciler.accept(["membership", server.name], true, options);
        if (typeof server.status === "string")
          stateReconciler.accept(
            ["status", server.name],
            { status: server.status },
            options,
          );
        if (
          Array.isArray(server.players) &&
          Number.isInteger(server.player_count) &&
          server.players.length === server.player_count
        )
          stateReconciler.accept(
            ["players", server.name],
            {
              players: server.players,
              player_count: server.player_count,
              ...(typeof server.players_available === "boolean"
                ? { players_available: server.players_available }
                : {}),
              ...(server.last_player_activity_at !== undefined
                ? { last_player_activity_at: server.last_player_activity_at }
                : {}),
            },
            options,
          );
      }
    return rebaseFleet(selected.value, selected.requestClock);
  }
  function rebaseFleet(data, requestClock) {
    const newer = (record, server) => {
      const revision = server.revision ?? data.revision;
      return (
        record &&
        (record.clock > requestClock ||
          (Number.isFinite(record.revision) &&
            (!Number.isFinite(revision) || record.revision > revision)))
      );
    };
    return {
      ...data,
      servers: data.servers
        .filter((server) => {
          const membership = stateReconciler.read(["membership", server.name]);
          return !(newer(membership, server) && membership.value === false);
        })
        .map((server) => {
          let next = server;
          for (const field of ["players", "status"]) {
            const update = stateReconciler.read([field, server.name]);
            if (newer(update, server))
              next = {
                ...next,
                .../** @type {Record<string, unknown>} */ (update.value),
              };
          }
          return next;
        }),
    };
  }
  /** All shared resource reads enter here before React Query publishes a result. */
  function reconcileResourceSnapshot(resource, target, key, data, ticket) {
    if (resource === "applicationMetrics")
      return reconcileMetricsSnapshot(data, { source: "http", ticket }).value;
    if (resource === "monitor")
      return reconcileMonitorSnapshot(data, target, ticket);
    if (
      resource === "tasks" &&
      (!Array.isArray(data) || !data.every(validTaskSnapshot))
    ) {
      const error = new Error("Invalid task list response");
      error.name = "InvalidResponseError";
      throw error;
    }
    const selected = stateReconciler.accept(["query", key], data, {
      source: "http",
      ticket,
    }).value;
    if (resource === "tasks" && Array.isArray(selected)) {
      const tasks = selected.map(
        (task) =>
          stateReconciler.task(task, { source: "http", ticket }).value ?? task,
      );
      const known = new Set(tasks.map((task) => task.id ?? task.task_id));
      for (const record of /** @type {import("./contracts.js").StateRecord<import("./contracts.js").TaskSnapshot>[]} */ (
        stateReconciler.entries("task")
      ))
        if (
          record.source === "event" &&
          record.clock > ticket.clock &&
          !known.has(record.value.id ?? record.value.task_id)
        )
          tasks.push(record.value);
      return tasks;
    }
    return selected;
  }
  const updateFleet = (name, patch, remove = false) => {
    queryClient.setQueriesData(
      resourceInvalidation(queryKeys.servers()),
      (current) =>
        !Array.isArray(current?.servers)
          ? current
          : {
              ...current,
              servers: current.servers
                .filter((server) => !remove || server.name !== name)
                .map((server) =>
                  server.name === name ? { ...server, ...patch } : server,
                ),
            },
    );
  };
  const refreshFleet = () => {
    const ticket = captureStateRequest();
    void recover([queryKeys.servers()], () => {
      if (!stateReconciler.current(ticket)) return;
      queryClient.setQueriesData(
        resourceInvalidation(queryKeys.servers()),
        (data) =>
          Array.isArray(data?.servers)
            ? rebaseFleet(
                data,
                stateReconciler.read(["fleet"])?.requestClock ?? 0,
              )
            : data,
      );
    });
  };

  /**
   * Synchronize validated backend event payloads with the shared server cache.
   * Unknown/incomplete events invalidate instead of overwriting authoritative data.
   */
  function synchronizeServerEvent(message, ticket) {
    if (!stateReconciler.current(ticket)) return false;
    if (
      message?.type === "resource_update" &&
      typeof message.topic === "string" &&
      message.topic.startsWith("resource-monitor:")
    ) {
      const name = message.topic.slice("resource-monitor:".length);
      const info = message.data?.process_info;
      const membership = stateReconciler.read(["membership", name]);
      const incomingEpoch = message.epoch ?? message.data?.epoch;
      if (
        !name ||
        !validProcessInfo(info) ||
        (membership?.value === false &&
          (!incomingEpoch || membership.epoch === incomingEpoch))
      )
        return false;
      const accepted = stateReconciler.accept(["monitor", name], message.data, {
        ticket,
        revision: message.revision ?? message.data?.revision,
        epoch: message.epoch ?? message.data?.epoch,
        eventId: message.event_id,
      });
      if (!accepted.accepted) return false;
      queryClient.setQueriesData(
        { queryKey: queryKeys.serverMonitor(name) },
        (current) => (current ? { ...current, process_info: info } : current),
      );
      return true;
    }
    if (
      !message ||
      message.type !== "event" ||
      typeof message.topic !== "string"
    )
      return false;
    const watched = new Set([
      "event:after_server_status_change",
      "event:after_server_start",
      "event:after_server_stop",
      "event:before_server_stop",
      "event:after_delete_server_data",
      "event:after_server_update",
      "event:after_server_install",
      "event:after_server_players_change",
    ]);
    if (!watched.has(message.topic)) return false;

    const data = message.data?.result ?? message.data;
    if (
      message.topic === "event:after_server_players_change" &&
      typeof data?.server_name === "string" &&
      Array.isArray(data.players) &&
      Number.isInteger(data.player_count) &&
      data.player_count === data.players.length &&
      data.players.every(
        (player) =>
          typeof player?.name === "string" && typeof player?.xuid === "string",
      )
    ) {
      const patch = {
        players: data.players,
        player_count: data.player_count,
        players_available: true,
        last_player_activity_at: new Date().toISOString(),
      };
      if (
        !stateReconciler.accept(["players", data.server_name], patch, {
          ticket,
          revision: message.revision ?? data.revision,
          epoch: message.epoch ?? data.epoch,
          eventId: message.event_id,
        }).accepted
      )
        return false;
      updateFleet(data.server_name, patch);
      queryClient.setQueriesData(
        { queryKey: queryKeys.serverPlayers(data.server_name) },
        (current) =>
          current && typeof current === "object" && !Array.isArray(current)
            ? {
                ...current,
                players: data.players,
                player_count: data.player_count,
              }
            : current,
      );
      void recover([queryKeys.globalPlayers()]);
      return true;
    }
    if (message.topic === "event:after_server_players_change") {
      refreshFleet();
      void recover([queryKeys.globalPlayers()]);
      return false;
    }
    const resolvedStatus =
      message.topic === "event:after_server_status_change"
        ? typeof data?.new_status === "string" && data.new_status.trim()
          ? data.new_status.trim()
          : typeof data?.result?.new_status === "string" &&
              data.result.new_status.trim()
            ? data.result.new_status.trim()
            : typeof data?.status === "string" &&
                data.status !== "success" &&
                data.status.trim()
              ? data.status.trim()
              : null
        : null;
    if (
      typeof data?.server_name !== "string" ||
      !data.server_name ||
      (message.topic === "event:after_server_status_change" &&
        !resolvedStatus) ||
      (message.topic === "event:after_server_start" &&
        data.status === "success" &&
        !["started", "already_running"].includes(data.outcome)) ||
      (message.topic === "event:after_server_stop" &&
        data.status === "success" &&
        !["stopped", "already_stopped"].includes(data.outcome))
    ) {
      refreshFleet();
      return false;
    }
    if (
      !stateReconciler.accept(
        ["event", message.topic, data?.server_name ?? ""],
        data,
        {
          ticket,
          revision: message.revision ?? data?.revision,
          epoch: message.epoch ?? data?.epoch,
          eventId: message.event_id,
        },
      ).accepted
    )
      return false;
    const name = data?.server_name;
    const isSuccess =
      data?.status === "success" ||
      data?.result?.status === "success" ||
      Boolean(resolvedStatus);
    if (typeof name === "string" && isSuccess) {
      const status =
        message.topic === "event:after_server_status_change"
          ? resolvedStatus
          : message.topic === "event:after_server_start" &&
              ["started", "already_running"].includes(data.outcome)
            ? "RUNNING"
            : message.topic === "event:after_server_stop" &&
                ["stopped", "already_stopped"].includes(data.outcome)
              ? "STOPPED"
              : null;
      if (typeof status === "string") {
        const patch = { status };
        if (
          !stateReconciler.accept(["status", name], patch, {
            ticket,
            revision: message.revision ?? data.revision,
            epoch: message.epoch ?? data.epoch,
          }).accepted
        )
          return false;
        updateFleet(name, patch);
      }
      if (
        status === "RUNNING" ||
        (message.topic === "event:after_server_start" &&
          ["started", "already_running"].includes(data.outcome))
      ) {
        void recover([queryKeys.serverMonitor(name)]);
      }
      if (
        (message.topic === "event:after_server_stop" &&
          ["stopped", "already_stopped"].includes(data.outcome)) ||
        (message.topic === "event:after_server_status_change" &&
          resolvedStatus === "STOPPED")
      ) {
        const stopped = { status: "success", process_info: null };
        stateReconciler.accept(["monitor", name], stopped, {
          ticket,
          epoch: message.epoch ?? data.epoch,
          revision: message.revision ?? data.revision,
        });
        queryClient.setQueriesData(
          { queryKey: queryKeys.serverMonitor(name) },
          (current) => (current ? stopped : current),
        );
      }
      if (message.topic === "event:after_delete_server_data") {
        if (
          !stateReconciler.accept(["membership", name], false, {
            ticket,
            revision: message.revision ?? data.revision,
            epoch: message.epoch ?? data.epoch,
          }).accepted
        )
          return false;
        updateFleet(name, {}, true);
        queryClient.removeQueries({ queryKey: queryKeys.server(name) });
        queryClient.removeQueries({ queryKey: queryKeys.serverMonitor(name) });
        stateReconciler.forget(["monitor", name]);
      }
      if (message.topic === "event:after_server_install") {
        if (
          !stateReconciler.accept(["membership", name], true, {
            ticket,
            revision: message.revision ?? data.revision,
            epoch: message.epoch ?? data.epoch,
          }).accepted
        )
          return false;
        stateReconciler.forget(["players", name]);
        stateReconciler.forget(["status", name]);
      }
      if (
        ["event:after_server_install", "event:after_server_update"].includes(
          message.topic,
        )
      )
        void recover([queryKeys.server(name)]);
      if (message.topic !== "event:after_delete_server_data")
        void recover([queryKeys.serverMonitor(name)]);
    }
    if (
      [
        "event:after_server_install",
        "event:after_server_update",
        "event:after_delete_server_data",
      ].includes(message.topic)
    )
      void recover([queryKeys.pluginSettings()]);
    void recover([queryKeys.audit()]);
    refreshFleet();
    return true;
  }

  /** Socket consumers only receive state frames accepted by the director. */
  function reconcileSocketMessage(message, ticket) {
    if (!stateReconciler.current(ticket)) return false;
    if (
      message?.type === "resource_update" &&
      message.topic === "application-metrics"
    ) {
      const result = reconcileMetricsEvent(message.data, { ticket });
      if (!result.accepted) return false;
      queryClient.setQueriesData(
        { queryKey: queryKeys.applicationMetrics() },
        result.value,
      );
      return true;
    }
    if (
      message?.type === "health_update" &&
      (message.topic === "health" || message.topic === "application-health")
    ) {
      if (message.data && typeof message.data === "object") {
        queryClient.setQueriesData(
          { queryKey: queryKeys.applicationHealth() },
          message.data,
        );
        queryClient.setQueryData(queryKeys.applicationHealth(), message.data);
        return true;
      }
      return false;
    }
    if (
      message?.type === "diagnostic_update" &&
      message.topic === "diagnostics"
    ) {
      if (message.data && typeof message.data === "object") {
        queryClient.setQueriesData(
          { queryKey: queryKeys.diagnostics() },
          message.data,
        );
        queryClient.setQueryData(queryKeys.diagnostics(), message.data);
        return true;
      }
      return false;
    }
    if (
      message?.type === "diagnostic_summary" &&
      message.topic === "diagnostics:summary"
    ) {
      if (message.data && typeof message.data === "object") {
        queryClient.setQueriesData(
          { queryKey: queryKeys.diagnostics() },
          (current) =>
            current && typeof current === "object"
              ? { ...current, summary: message.data }
              : current,
        );
        queryClient.setQueryData(queryKeys.diagnostics(), (current) =>
          current && typeof current === "object"
            ? { ...current, summary: message.data }
            : current,
        );
        return true;
      }
      return false;
    }
    if (message?.type === "task_update") {
      const accepted = stateReconciler.task(message.data, {
        ticket,
        revision: message.data?.revision ?? message.revision,
        epoch: message.data?.epoch ?? message.epoch,
        eventId: message.event_id,
      });
      if (!accepted.accepted) return false;
      publishTaskSnapshot(message, accepted.value);
      return true;
    }
    if (
      message?.type === "resource_update" &&
      message.topic?.startsWith("resource-monitor:")
    )
      return synchronizeServerEvent(message, ticket);
    if (
      message?.type === "event" &&
      /^event:(after_server_|before_server_stop|after_delete_server_data)/.test(
        message.topic ?? "",
      )
    ) {
      // Plugin events outside the shared resource set still reach plugin listeners.
      if (lifecycleEvents.some((topic) => message.topic === `event:${topic}`))
        return synchronizeServerEvent(message, ticket);
    }
    if (message?.type === "event") {
      const event = message.topic?.replace(/^event:/, "");
      const resources = Object.hasOwn(mutationResources, event)
        ? mutationResources[event]
        : null;
      if (resources) {
        const payload = message.data;
        if (payload?.result?.status && payload.result.status !== "success")
          return true;
        if (!payload || payload.result?.status !== "success") {
          void recover(resources(payload?.server_name));
          return false;
        }
        const name = payload.server_name ?? payload.result.server_name;
        const accepted = stateReconciler.accept(
          ["event", message.topic, name ?? ""],
          null,
          {
            ticket,
            revision: message.revision,
            epoch: message.epoch,
            eventId: message.event_id,
          },
        );
        if (!accepted.accepted) return false;
        const keys = [...resources(name), queryKeys.audit()];
        void recover(keys);
      }
    }
    return true;
  }

  function publishTaskSnapshot(message, snapshot) {
    operationCoordinator.reconcileTask(message, { synchronize: true });
    const id = snapshot.id ?? snapshot.task_id;
    queryClient.setQueriesData(
      {
        queryKey: queryKeys.tasks(),
        predicate: (query) =>
          query.queryKey.length <= 2 && Array.isArray(query.state.data),
      },
      (tasks) => {
        if (!tasks) return tasks;
        const matches = (task) => (task.id ?? task.task_id) === id;
        // "unknown" is frontend recovery state, not a backend TaskSnapshot.
        if (snapshot.status === "unknown")
          return tasks.filter((task) => !matches(task));
        return tasks.some(matches)
          ? tasks.map((task) => (matches(task) ? snapshot : task))
          : [...tasks, snapshot];
      },
    );
  }
  function reconcileTaskResponse(data, ticket) {
    const result = stateReconciler.task(data, { source: "http", ticket });
    if (result.value)
      publishTaskSnapshot(
        { type: "task_update", data: result.value },
        result.value,
      );
    return result.accepted;
  }

  return {
    captureStateRequest,
    reconcileMonitorSnapshot,
    reconcileServerSnapshot,
    reconcileResourceSnapshot,
    synchronizeServerEvent,
    reconcileSocketMessage,
    reconcileTaskResponse,
  };
}
