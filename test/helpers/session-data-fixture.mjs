// Deterministic in-memory SessionData for tests that drive `Session.fromData`.
// It mirrors the writable data contract Relay relies on (DSH 0.4):
// `snapshotEvents`, `append`, `flush` (writes the not-yet-stored suffix), `close`.
// Real persisted data/caches are exercised by host-compatibility.test.mjs.
import { deepFreeze } from '@deepseek-ai/dsh-util-values'
import { SessionLogOffset } from '@deepseek-ai/dsh-session'
import { Session } from '@deepseek-ai/dsh-session-store'

/**
 * Build writable SessionData over a mutable event list.
 * @param {object} options
 * @param {object} options.header - session header (id/version/cwd/...).
 * @param {readonly object[]} [options.events] - events loaded/stored already.
 * @param {number} [options.inheritedEventCount] - fork-inherited prefix length.
 * @param {(suffix: readonly object[], log: readonly object[]) => void | Promise<void>} [options.onFlush]
 *   called by `flush()` with the events appended since construction; tests use
 *   it to record persisted writes and advance their stored log.
 */
export function memorySessionData({ header, events = [], inheritedEventCount = 0, onFlush } = {}) {
  const log = events.map(event => deepFreeze(event))
  let storedCount = log.length
  const data = {
    header,
    inheritedEventCount: SessionLogOffset(inheritedEventCount),
    get seq() { return SessionLogOffset(log.length) },
    get isEmpty() { return log.length === 0 },
    snapshotEvents(from = 0, to = log.length) {
      return Object.freeze(log.slice(Number(from), Number(to ?? log.length)))
    },
    eventAt(seq) { return log[Number(seq)] },
    readEvents(from = 0, to = log.length) { return Promise.resolve(data.snapshotEvents(from, to)) },
    append(batch) { log.push(...batch) },
    async flush() {
      const suffix = log.slice(storedCount)
      if (suffix.length === 0) return
      if (onFlush) await onFlush(suffix, log)
      storedCount = log.length
    },
    async close() {},
    readonlyView() { return data },
    getState() { return undefined },
    getStates() { return { asOfSeq: SessionLogOffset(log.length), states: {}, meta: {} } },
    fork() { throw new Error('session data fork is not supported by this fixture') },
  }
  return data
}

/** Detached Session over a fresh in-memory data object. */
export function detachedSession({ header, events = [], inheritedEventCount = 0, mode = 'restore' } = {}) {
  const data = memorySessionData({ header, events, inheritedEventCount })
  return Session.fromData(data, { mode })
}

/**
 * Minimal SessionDataService double for fake host contexts.
 * `create` builds fresh data from meta/seed; `open` restores stored events and
 * reports the newly flushed suffix through `onFlush`.
 */
export function fakeSessionData({ headerOf, eventsOf, inheritedOf = () => 0, onFlush, createHeader }) {
  return {
    async create(id, meta = {}, options = {}) {
      const header = createHeader
        ? createHeader(id, meta)
        : { id, createdAt: meta.createdAt ?? 0, isSeeded: false,
            ...(meta.cwd === undefined ? {} : { cwd: meta.cwd }),
            ...(meta.agentPreset === undefined ? {} : { agentPreset: meta.agentPreset }) }
      return memorySessionData({ header, events: options.seed ?? [], inheritedEventCount: options.inheritedEventCount ?? 0 })
    },
    async open(_id, options = {}) {
      const events = eventsOf()
      if (options.mode !== 'write' || events.length === 0) {
        const error = new Error(`session "${_id}" not found`)
        error.name = 'SessionPersistenceNotFoundError'
        throw error
      }
      return memorySessionData({
        header: headerOf(), events, inheritedEventCount: inheritedOf(), onFlush,
      })
    },
  }
}
