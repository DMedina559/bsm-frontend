import { use, useMemo } from "react";
import { useTimeFormatter } from "@bedrock-server-manager/react/useTimeFormatter";
import { TimeContext } from "../contexts/TimeContext";

export function useTimeFormat() {
  const context = use(TimeContext);
  const formatter = useTimeFormatter(context.timezone);
  return useMemo(() => ({ ...context, ...formatter }), [context, formatter]);
}
