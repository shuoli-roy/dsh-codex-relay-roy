import { createElement } from 'react';
import { CodexStatsPills } from './CodexStatsPills.tsx';

const DOCK = 'conversation.composer.dock';
const PRIORITY = -1; // Official SlotRegistry: lower priorities win each list id cell.

function shippedStats(entry) {
  return entry.options?.id === 'stats' && (entry.options.priority ?? 0) === 0
    && (entry.options.order ?? 0) === 0 && entry.locale === 'chat'
    && entry.component !== undefined && typeof entry.inject === 'function'
    && entry.store === undefined && entry.children === undefined;
}

/**
 * Wrap the public ledger's exact stock entry, never a guessed private SlotCore.
 * Selectors are chain-only in DSH 0.2: returning null from a list occupant would
 * consume the cell. The bridge instead delegates to the unchanged stock component
 * and props for every non-Codex Session. The original priority-0 entry stays live.
 */
export function installCodexStats(ctx) {
  return ctx.inject(['slots', 'modelDirectories'], scope => {
    const slots = scope.slots;
    if (typeof slots.entries !== 'function' || typeof slots.entriesOfSlot !== 'function'
      || typeof slots.subscribe !== 'function' || typeof slots.inject !== 'function') {
      console.warn('DSH-Codex Relay statistics safety UI unavailable: public SlotRegistry inspection API is missing.');
      return;
    }
    const label = scope.locale.bind('relay.codex');
    return slots.inject(DOCK, () => {
      let captured, bridge, removeBridge;
      let retiredStock;
      let stopped = false, busy = false, again = false;
      const drop = () => {
        const remove = removeBridge;
        removeBridge = undefined; captured = undefined; bridge = undefined;
        remove?.();
      };
      const reconcileOnce = () => {
        const entries = slots.entries(DOCK);
        const occupants = entries.filter(entry => entry.options?.id === 'stats' && entry.component !== bridge);
        const stock = occupants.find(shippedStats);
        // Never steal another provider's deliberately higher-priority occupant.
        const competing = occupants.some(entry => entry !== stock && (entry.options.priority ?? 0) <= 0);
        if (captured && (stock !== captured || competing)) drop();
        if (!stock || competing || stock === retiredStock) return;
        if (captured) {
          const winner = slots.entriesOfSlot(DOCK).find(entry => entry.options.id === 'stats');
          if (winner?.component !== bridge) { retiredStock = captured; drop(); }
          return;
        }
        // A stock crash may have abdicated its registration while retaining its
        // ledger row. Only an actually live stock winner may authorize wrapping.
        const winner = slots.entriesOfSlot(DOCK).find(entry => entry.options.id === 'stats');
        if (winner !== stock) return;
        const Stock = stock.component;
        const Bridge = props => createElement(CodexStatsPills, { ...props, stockComponent: Stock });
        const remove = slots.register({
          name: DOCK, id: 'stats', order: 0, priority: PRIORITY, locale: stock.locale,
          inject: (...args) => ({
            ...stock.inject(...args),
            royStatsDirectory: scope.modelDirectories.directoryFor(args[0]).store,
            royStatsLabel: label,
          }),
        }, Bridge);
        captured = stock; bridge = Bridge; removeBridge = remove;
      };
      const reconcile = () => {
        if (stopped) return;
        if (busy) { again = true; return; }
        busy = true;
        try {
          do { again = false; reconcileOnce(); } while (again && !stopped);
        } finally { busy = false; }
      };
      const unsubscribe = slots.subscribe(DOCK, reconcile);
      try { reconcile(); } catch (error) { unsubscribe(); drop(); throw error; }
      return () => {
        if (stopped) return;
        stopped = true; unsubscribe(); drop();
      };
    });
  });
}
