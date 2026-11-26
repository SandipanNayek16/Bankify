import { Account, Client, Databases, ID, Users } from "node-appwrite";

/** Optional server-only Appwrite seam. The demo does not create this client. */
export function createAppwriteAdminClient() {
  const endpoint = process.env.APPWRITE_ENDPOINT;
  const projectId = process.env.APPWRITE_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;
  if (!endpoint || !projectId || !apiKey) return null;

  const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
  return {
    account: new Account(client),
    database: new Databases(client),
    users: new Users(client),
  };
}

export function createAppwriteAccountClient(session?: string) {
  const endpoint = process.env.APPWRITE_ENDPOINT;
  const projectId = process.env.APPWRITE_PROJECT_ID;
  if (!endpoint || !projectId) return null;
  const client = new Client().setEndpoint(endpoint).setProject(projectId);
  if (session) client.setSession(session);
  return { client, account: new Account(client), id: ID.unique };
}
