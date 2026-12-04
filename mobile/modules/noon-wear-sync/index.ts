import { requireOptionalNativeModule } from "expo-modules-core";

export interface NoonWearSyncNativeModule {
  putDataItem(path: string, jsonPayload: string): Promise<number>;
  sendMessage(path: string, payload: string): Promise<number>;
  getConnectedNodeCount(): Promise<number>;
}

export default requireOptionalNativeModule<NoonWearSyncNativeModule>(
  "NoonWearSync"
);
