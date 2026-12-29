import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
const require = createRequire(import.meta.url);
const React = require('react');

// Minimal executable reproduction of the audited previous ownership predicates.
// This models two independent disclosure owners; it is not the installed DSH UI.
test('old mounted shadow cannot be reopened by native disclosure while custom body remains collapsed', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) globalThis[key] = dom.window[key];
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { render, fireEvent, cleanup } = await import('@testing-library/react');
  let mounts = 0;
  function OldReplacement() {
    React.useLayoutEffect(() => { mounts++; return () => { mounts--; }; }, []);
    const [open, setOpen] = React.useState(false); // completed process with a final answer
    return React.createElement('section', null,
      React.createElement('button', { onClick: () => setOpen(v => !v) }, 'Custom disclosure'),
      React.createElement('div', { hidden: !open }, 'Commentary retained in replacement'));
  }
  function OldShadow({ mounted }) {
    // Original process-presentation.tsx: mounted && safe && ownedSteps -> hidden span.
    return mounted ? React.createElement('span', { hidden: true, 'data-old-shadow': true }) : React.createElement('p', null, 'Native saved assistant text');
  }
  function Scene() {
    const [nativeOpen, setNativeOpen] = React.useState(false);
    return React.createElement(React.Fragment, null,
      React.createElement('button', { onClick: () => setNativeOpen(v => !v), 'aria-expanded': nativeOpen }, 'Native disclosure'),
      React.createElement(OldShadow, { mounted: true }),
      React.createElement('div', { hidden: !nativeOpen, 'data-host-wrapper': true }, React.createElement(OldReplacement)));
  }
  const ui = render(React.createElement(Scene));
  try {
    assert.equal(mounts, 1, 'hidden host keeps replacement mounted');
    assert.equal(ui.queryByText('Native saved assistant text'), null, 'shadow removed native body');
    for (let i = 0; i < 3; i++) {
      fireEvent.click(ui.getByText('Native disclosure'));
      assert.equal(ui.container.querySelector('[data-host-wrapper]').hidden, false);
      assert.equal(ui.getByText('Commentary retained in replacement').hidden, true, 'native open cannot open custom local disclosure');
      assert.equal(ui.queryByText('Native saved assistant text'), null);
      fireEvent.click(ui.getByText('Native disclosure'));
    }
  } finally { cleanup(); assert.equal(mounts, 0); dom.window.close(); }
});
