const mockSetting = process.env.USE_MOCK_DATA?.trim().toLowerCase();
const nodeEnvironment = process.env.NODE_ENV?.trim().toLowerCase();

if (mockSetting && mockSetting !== "true" && mockSetting !== "false") {
  throw new Error("USE_MOCK_DATA must be set to either true or false.");
}

export const USE_MOCK_DATA = mockSetting === "true";

if (USE_MOCK_DATA && nodeEnvironment === "production") {
  throw new Error("Mock data mode is disabled in production. Set USE_MOCK_DATA=false.");
}
