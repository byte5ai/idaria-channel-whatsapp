# Changelog

## 0.6.0

- **Breaking: needs idaria kernel 2.x.** The channel follows the kernel's renamed code names (byte5ai/idaria#2978, hard cut, no alias): it builds against `@idaria/plugin-api` 2.4.0 and `@idaria/channel-sdk` 0.6.2 (neither on npm yet when this was written), and `compat.core` is `>=2.4.0 <3.0`. An older kernel refuses this version; kernel 2.x refuses the versions before it. In the code: `chatId`, `chatType`, `chatKey`, `chatRef`, `chatDelivery`, `emitChatMessage` / `reportChatMessage`, `registerChatSendProvider` / `sendToChat`, `ChatRosterProvider`, `ChatMessageEvent`, `pendingClarifyingQuestion`. The plugin's own names follow (`src/chatMessages.ts`, the `chat` send provider). WhatsApp's own message field `conversation` (Baileys) stays.
- A stored delivery reference (triggers, routines) is now written and read as `{ kind: "channel", channelId, chatId }`. The kernel's migration rewrites the references this channel stored as `conversationId`; this version must be installed together with the kernel update, an older version does not read a migrated reference. No setup field, vault key, auth state or route changed.
- Texts use the words of the binding idaria glossary of 2026-12-08 (`docs/terminology.md` in byte5ai/idaria): administrator (was operator, Betreiber), chat (was conversation, Unterhaltung), moderation (was facilitation), agent runtime (was orchestrator), kernel, model provider (was LLM provider), secret, idaria Hub for the standard source; in German also Kanal, Agentenlaufzeit, Tool, Zuordnung, Standard-Ansprechpartner, Genehmigung and Leserkreis. This covers both READMEs, the manifest description, setup guide and comments, code comments, test names, and the English texts the channel reports or logs (send refusals such as "the administrator's allowlist does not include this number", the re-pair and logout log lines). The kernel's web interface is called idaria Admin in both READMEs, and the plugin's own page is the WhatsApp page in idaria Admin. A model is assigned to the agents, not to the agent runtime. These text changes are prose only; the renamed identifiers are listed in the first entry.

## 0.5.1

- Failure texts the channel hands to the kernel and to its admin page (send outcomes, roster status, connection state, logout) are now fixed English sentences with a code; WhatsApp's own error text goes to the server log under the same code (idaria ADR 0406).
- A roster that is not complete also carries `statusCode` (builds against `@idaria/channel-sdk` 0.3.29; no new `compat.core` floor, an older kernel ignores the field).
- Builds and tests against `@idaria/plugin-api` 1.120.0 and `@idaria/channel-sdk` 0.3.28 from npm (exact `devDependencies`, ADR 0405 in byte5ai/idaria) instead of a core checkout next to this repository; `npm ci` is the whole setup. The tsconfig `paths` to `../middleware/packages/*` and the test variables `IDARIA_CHANNEL_SDK_DIST` / `IDARIA_PLUGIN_API_DIST` are gone.
- **`compat.core` is `>=1.120.0 <2.0`** (was `>=1.87.0`): its lower bound equals the `@idaria/plugin-api` devDependency, and `npm run build` refuses to build the ZIP when they differ, so the plugin compiles against the oldest host it promises to support. 1.120.0 is the first plugin-api version on npm. The next released version therefore installs only on kernels from v0.271.1; installed versions keep running. Publish it only after the instances it serves run v0.271.1 or later (idaria.byte5.net runs v0.267 as of 2026-12-07).
- The plain-text test for consultations follows channel-sdk 0.3.28 (ADR 0379 in byte5ai/idaria): a colleague's delivered contribution is no longer rendered inside the answer, only the failure line. The renderer comes from the host, so WhatsApp already behaves this way on hosts with plugin-api 1.115.0 or later (channel-sdk 0.3.24, where the change arrived); the README now says so.
- No runtime change: `dist/plugin.js` is byte-identical to the previous build (the `@idaria/*` packages stay external); the packaged `package.json` differs only by the two new `devDependencies`.

## 0.5.0

<!-- rebrand-keep:start -->
### Product rename omadia -> idaria

- The plugin id is now `@idaria/channel-whatsapp` (was `@omadia/channel-whatsapp`). Hard cut, no alias for the old id.
- Peer/dev dependencies moved from `@omadia/{plugin-api,channel-sdk}` to `@idaria/*`; `tsconfig` paths, test bundle externals and the hub URL (`https://hub.idaria.ai`) follow.
- The default of the setup field `device_name` is now `idaria` (was `Omadia`). Already paired devices keep the old linked-device label on the phone until re-paired.
- The Baileys auth state lives in the plugin memory subtree `agent:@omadia/channel-whatsapp:*` (`/memories/agents/@omadia/channel-whatsapp/wa/…`), now `@idaria/channel-whatsapp`. The instance migration must move it, otherwise a new QR pairing is needed.
<!-- rebrand-keep:end -->
- Unchanged: behaviour, setup fields, routes and webhook paths.

## 0.4.0

Reminders, triggers and routines on WhatsApp (byte5ai/idaria#1086, spec 2042 §5.12).

- **Every turn opens the kernel's routines scope** (`routinesIntegration.beginRoutineTurn`) around `agent.chat`, on every bound turn (a rejected turn opens none: nobody answers, so nothing may be set), with the WhatsApp user id the agent sees, `channel: 'whatsapp'` and the delivery ref `{ kind: 'channel', channelId, conversationId: <chat jid> }`. Only then does the kernel offer `manage_routine` and the trigger tools here. `conductorBinding: false` for every chat (as Telegram): a group, or one linked number shared by every agent, is not where the person's Conductor reminders go.
- **Deliveries** go out through a proactive sender registered as `whatsapp` (`publishProactiveSend`), through the single emitter: an agent's message keeps its speaker (name line where needed), a kernel text speaks as `system`, `NO_REPLY` is dropped. A ref naming a bot (`asChannelKey`, the installation is one number), a non-WhatsApp id, a group while **Ignore groups** is on, or a number outside the allowlist is refused (the run fails, nothing is sent). The policy check is shared with `sendToConversation`. The sender is removed on close.
- `routinesIntegration@1` is declared under `optional_requires`. Without the service (no database) turns run exactly as before.

## 0.3.0

User-visible texts no longer say "Orchestrator" (spec 2042 §6 criterion 12, `docs/terminology.md`): the manifest description, the package description, the README and the admin page now speak of your agents and the agent runtime.

- A typed "2" to a numbered `choice`/`topic`/`slots` question reaches the agent as the option it names, using the channel SDK's `PendingInteractiveStore` / `resolveTypedInteractiveReply` (criterion 30). **Needs the kernel release that ships these SDK exports** (`compat.core` is set by the release).

## 0.2.1

- The manifest now declares `raw.githubusercontent.com` as an outbound host.
  Baileys reads the current WhatsApp Web version from there before it connects;
  the call was already made in 0.2.0 but was not declared, so the model gateway
  saw an undeclared egress. If the host is blocked the plugin still falls back to
  the bundled version, as before.

## 0.2.0

Agents as colleagues (idaria epic byte5ai/idaria#2042, issue #4). Needs a kernel
with the speaker/decoration/roster contracts (idaria#2045, #2086, #2087); do not
publish before that kernel is live.

- **One outbound path, every message attributed.** All output goes through one
  emitter on the SDK plain-text renderer (`renderPlainAnswer`). Every message
  carries a speaker (agent or `system`); an answer without one is never sent
  and the user gets a system error text instead. Plugin-originated texts speak
  as `system`.
- **Speaker only where unclear (INV-4).** One identity per installation, so a
  plain name line (`Mira: ...`) appears only when several agents speak in a
  conversation or on the first answer after a change. The history is kept in the
  plugin-wide memory tree and survives restarts.
- **Consultations** render as plain attribution (`Jonas: ...`); a `system`
  notice (for example the confirmation of `/agent Mira`) is its own text.
- **Decorations.** Removed the eyes receipt reaction, the follow-up list, the
  disclaimer line and the emoji on choice cards/attachments. Choice cards are
  numbered text. The only declared decoration is the AI disclosure line
  (`ai_disclosure_line`, part of the answer text per `ai_disclosure_frequency`);
  the typing indicator stays as the pace signal.
- **`/agent <Name>`, `/agent` (clears the selection) and `/agents` (lists)** are
  passed on verbatim as ordinary messages to the ChatAgent the channel resolver
  returned; it carries them out and replies with a `system` notice. The plugin
  parses nothing and calls no selection service. In groups a command counts as
  addressed even without a mention (`/agents` included, which the first 0.2.0
  draft missed).
- **Routing by the platform's decision.** Each turn asks the `channelResolver`
  for `(whatsapp, <chat jid>)` with the sender's principal. `bound`: the agent
  answers. `reject`: nobody answers; the resolver's ChatAgent still receives the
  text (it handles `/agent`) but whatever it returns is posted as `system`, an
  agent answer to a rejected turn is replaced by the notice, and without any
  agent the notice itself is posted as `system`. There is no fallback agent and
  a resolver error is a loud `system` failure text, not a silent default agent.
  Without a published resolver (minimal deployment) the single orchestrator
  answers, as before.
- **No `chatAgent@1` fallback.** The agent always comes from the resolver's
  result (`resolveChannelRoute`), also on `reject`. The singleton is read per
  turn only on a host that publishes no resolver; the activation-time lookup
  (and its "orchestrator unavailable" error) is gone.
- **Selection key and locale.** The key passed to `resolve` is the group JID, or for a
  direct chat the phone-number JID once WhatsApp reveals it (LID otherwise), so
  a chat reached by number and by LID is one selection; send targets are
  unchanged, and a direct-chat binding must name the phone-number JID. Plus the principal. A locale is
  passed only if the turn states one (`metadata.locale`, normalised to
  `de`/`en`); WhatsApp states none, so notices default to German.
- **One principal form.** The sender is `user:whatsapp-phone:<jid>`, built with
  the SDK's `channelUserPrincipal` / `turnPrincipal` (replaces the hand-made
  `user:whatsapp:<jid>`). LID decision: the id is the phone-number JID whenever
  WhatsApp reveals it (`senderPn` / `participantPn`), so a direct chat and any
  LID group are one person; if only the LID is visible, the LID JID is the id
  (no number is guessed). `userRef.id` (memory keys, roster) is unchanged.
- **Polls and question cards as plain text (criterion 30) are the kernel's.** The
  kernel posts a poll or card this channel does not show natively as numbered
  text through `sendToConversation`, keeps the open question and turns a typed
  reply into the `card_answer`; the plugin has no card code. A targeted-send and
  a conversation-send provider are registered (feature-detected) and declare
  nothing (no `poll`, `card`, `asChannelKey`, `mentions`); a poll or card that
  reaches them anyway is refused. They send as `system`, return the WhatsApp
  message id, decline `asChannelKey` (one number cannot be another agent's
  identity), honour `ignore_groups` and the allowlist, and return
  unreachability instead of throwing.
- **`created` message events.** Inbound messages are reported to the kernel
  (`emitConversationMessage`) with `replyToMessageId` (the quoted WhatsApp
  message id), `addressedToBot` (direct chat, mention, reply to the bot,
  command) and the platform-stated author. The delivery mode comes from
  `conversationDelivery` / `isAllMessagesSubscribed`: `addressed` reports only
  what addresses the bot, `all` also unaddressed group messages and leaves the
  turn to the engine, `none` nothing.
- **A typed answer starts no turn.** An addressed message is reported with
  `reportConversationMessage` before the turn; if the kernel took it as the
  typed answer to an open poll or card (`answeredCard`), the plugin starts no
  turn (no pace acknowledgement, no agent reply). The wait is bounded (1.5 s);
  a timeout or error is logged and the turn starts. Without the method (older
  kernel) it is `emit` and the turn, as before.
- **`compat.core` is `>=1.75.0 <2.0`** (placeholder; the final range is set with
  the release).
- **Groups (`ignore_groups` off).** The bot answers only when @mentioned,
  replied to, or given `/agent`; its own mention token is stripped from the
  text. It answers only while WhatsApp lists the group members; otherwise one
  system notice per group per 10 minutes. A roster provider
  (`registerRosterProvider`, feature-detected) reports `complete`, `partial` or
  `unknown` from Baileys `groupMetadata`, cached 30 s and dropped on
  membership changes.
- **Turn context.** Turns now carry `channelType`, `channelKey`,
  `conversationType` (`group`/`direct`) and a `TurnOrigin` (conversation id,
  speaker, message id) so the kernel can tell groups from direct chats.
- **Pace.** The agent call runs through the SDK's `runPacedTurn`: the typing
  indicator ("composing") from the start and renewed every 8 s, exactly one
  acknowledgement ("Ich kümmere mich darum, das dauert einen Moment.") after 8 s
  of work, no progress messages. WhatsApp has no reply window, so a late answer
  is an ordinary message. The acknowledgement goes out under the routed agent's
  own speaker (known up front from the resolver's `speaker`), in the words of
  the pace template; only without a resolver speaker it is `system`. The
  on-demand answer details are not put into the message text.
- **Per-agent identity is not supported** (one number per installation); see the
  README for what it would take. Agents are selected with `/agent`; `/agents` lists them.
- Tests: `npm test` (`node:test` + esbuild, no new dependencies) covers speaker
  attribution on every emitter path, plain-text rendering, the decoration
  registry and group addressing/roster.

## 0.1.9

- Declare the capabilities this channel resolves through `ctx.services.get`
  (idaria#838), retiring the `@idaria/channel-whatsapp` row in
  `STANDALONE_LEGACY_SERVICE_GRANTS_2026_08_20`. `chatAgent@^1` under
  `requires:` (provided by `@idaria/orchestrator`); `channelResolver@1`
  under `optional_requires:` (kernel-published, absence survivable).
