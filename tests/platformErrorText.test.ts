// idaria ADR 0406: what WhatsApp (Baileys) says never travels upward; a code and
// a fixed sentence do, and the original is logged under the same code.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import express from 'express';

import { createAdminRouter } from '../src/adminRouter.js';
import {
  describeErrorForLog,
  PLATFORM_ERROR_TEXT,
  platformErrorStatus,
  platformErrorText,
  type PlatformErrorCode,
} from '../src/platformErrorText.js';
import { createWhatsAppRosterProvider } from '../src/roster.js';
import { createWhatsAppSendProviders } from '../src/sendProviders.js';
import { createChannelState } from '../src/state.js';
import { WhatsAppConnection } from '../src/whatsappConnection.js';

const MARKER = 'MARKER https://web.whatsapp.example/ws?secret=1';
const GROUP = '120363000000000000@g.us';

const clean = (value: unknown): void => {
  const text = JSON.stringify(value);
  assert.ok(!text.includes('MARKER') && !text.includes('secret'), text);
};

const fail = async (): Promise<never> => {
  throw Object.assign(new Error(MARKER), { requestBody: 'BODY-SECRET' });
};

describe('failure text (ADR 0406)', () => {
  it('every sentence is fixed text without a URL', () => {
    for (const code of Object.keys(PLATFORM_ERROR_TEXT) as PlatformErrorCode[]) {
      assert.match(code, /^[a-z][a-z0-9_]*$/);
      assert.doesNotMatch(platformErrorText(code), /:\/\//);
    }
  });

  it('the log line names the allow-listed fields only', () => {
    const line = describeErrorForLog(Object.assign(new Error('boom'), { requestBody: 'BODY-SECRET' }));
    assert.equal(line, 'name=Error message=boom');
  });

  it('reads the status of a Boom error, as Baileys throws them', () => {
    const boom = Object.assign(new Error(MARKER), { isBoom: true, output: { statusCode: 403 } });
    assert.equal(platformErrorStatus(boom), 403);
    assert.match(describeErrorForLog(boom), /status=403 /);
  });

  it('a failed send answers with the fixed sentence; the log holds the original', async () => {
    const logs: string[] = [];
    const { conversation } = createWhatsAppSendProviders({
      emitter: { emit: fail },
      policy: { ignoreGroups: false, allowlist: new Set() },
      log: (line) => void logs.push(line),
    });
    const out = await conversation.sendToConversation(GROUP, { text: 'x' });
    assert.deepEqual(out, { outcome: 'unreachable', code: 'channel_error', message: platformErrorText('send_failed') });
    clean(out);
    assert.match(logs.join('\n'), /send_failed .*MARKER/);
    assert.doesNotMatch(logs.join('\n'), /BODY-SECRET/);
  });

  it('a roster that cannot be read carries a code and the fixed sentence', async () => {
    const logs: string[] = [];
    const roster = await createWhatsAppRosterProvider({
      isConnected: () => true,
      ownIdentity: () => ({ jid: '4917000000000@s.whatsapp.net', lid: '' }),
      groupMetadata: fail,
      log: (line) => void logs.push(line),
    }).getRoster(GROUP);
    assert.equal(roster?.statusCode, 'member_list_failed');
    assert.equal(roster?.statusDetail, platformErrorText('member_list_failed'));
    clean(roster);
    assert.match(logs.join('\n'), /member_list_failed .*MARKER/);
  });

  it('a socket that cannot be opened leaves no platform text in the state the admin page shows', async () => {
    const logs: string[] = [];
    const state = createChannelState();
    const conn = new WhatsAppConnection({
      memory: { exists: fail, readFile: fail, writeFile: fail, createFile: fail, delete: fail, list: fail },
      state,
      log: (_level: string, message: string) => void logs.push(message),
    } as unknown as ConstructorParameters<typeof WhatsAppConnection>[0]);
    try {
      await (conn as unknown as { openSocket(): Promise<void> }).openSocket();
      assert.equal(state.status, 'error');
      assert.equal(state.lastError, platformErrorText('socket_failed'));
      clean(state);
      assert.match(logs.join('\n'), /socket_failed .*MARKER/);
    } finally {
      await conn.close();
    }
  });

  it('a failing logout answers the admin page with the fixed sentence and logs the original', async (t) => {
    const logs: string[] = [];
    const app = express();
    app.use(
      createAdminRouter({
        uiAssetsPath: '.',
        state: createChannelState(),
        smokeMode: false,
        onLogout: fail,
        log: (line) => void logs.push(line),
      }),
    );
    const server = app.listen(0);
    await once(server, 'listening');
    t.after(() => void server.close());
    const res = await fetch(`http://127.0.0.1:${String((server.address() as AddressInfo).port)}/api/logout`, { method: 'POST' });
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { ok: false, error: platformErrorText('logout_failed') });
    assert.match(logs.join('\n'), /logout_failed .*MARKER/);
  });
});
