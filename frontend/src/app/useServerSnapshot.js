import { useServerSnapshot as useSharedServerSnapshot } from "@bedrock-server-manager/react/useServerSnapshot";
import { useAuth } from "../contexts/AuthContext";
import { getPreferenceIdentity } from "./backendIdentity";

/** Observe one accepted fleet entry without changing the query's request owner. */
export function useServerSnapshot(name) {
  const { user, sessionGeneration } = useAuth();
  const identity = getPreferenceIdentity(user);
  return useSharedServerSnapshot({ name, identity, sessionGeneration });
}
