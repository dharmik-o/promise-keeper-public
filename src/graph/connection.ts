import { kvs } from '@forge/kvs';

/**
 * SPEC 6.6: remember the connector's connection id. The docs show the payload both with and without a
 * `body` wrapper, so accept both (NOTES, 15 Dec).
 */
export async function handleConnectionChange(event: any) {
  const req = event?.body ?? event;
  console.log('onConnectionChange', req?.action, req?.connectionId);
  if (req?.action === 'DELETED') await kvs.deleteSecret('connector:connectionId');
  else if (req?.connectionId) await kvs.setSecret('connector:connectionId', req.connectionId);
  return { success: true, message: `Connection ${req?.action} handled` };
}
