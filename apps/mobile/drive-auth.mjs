const READ_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const WRITE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export async function mobileDriveToken(sdk, config = {}) {
  const scopes = config.write ? [READ_SCOPE, WRITE_SCOPE] : [READ_SCOPE];
  const required = config.write ? WRITE_SCOPE : READ_SCOPE;
  sdk.configure({ webClientId: config.webClientId || undefined, scopes, offlineAccess: false });
  await sdk.hasPlayServices({ showPlayServicesUpdateDialog: !config.silent });
  if (config.clearToken && typeof sdk.clearCachedAccessToken === 'function') {
    await sdk.clearCachedAccessToken(config.clearToken).catch(() => {});
  }
  let result = null;
  const shouldTrySilent = Boolean(config.silent) || Boolean(await sdk.hasPreviousSignIn?.());
  if (shouldTrySilent && typeof sdk.signInSilently === 'function') {
    try {
      const silent = await sdk.signInSilently();
      if (silent?.type === 'success' && silent.data?.scopes?.includes(required)) result = silent;
    } catch {   }
  }
  if (!result) {
    if (config.silent) throw Error('Google sign-in needs attention. Reconnect Google Drive.');
    result = await sdk.signIn();
  }
  if (result.type !== 'success') throw Error('Google sign-in cancelled.');
  if (!result.data.scopes?.includes(required)) throw Error(config.write ? 'Google Drive write permission was not granted.' : 'Read-only Drive permission was not granted.');
  const { accessToken } = await sdk.getTokens();
  if (!accessToken) throw Error('Google did not return a Drive access token.');
  return { access_token: accessToken, scope: scopes.join(' '), expires_in: 3000 };
}
