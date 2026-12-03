import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { analyticsVisitId, startVisitAnalytics } from "../app/lib/visit-analytics-client.ts";

function browser(t, { hidden = false, gpc = false, send } = {}) {
  let now = 1_000_000;
  let nextHandle = 1;
  const tasks = new Map();
  const storage = new Map();
  const events = [];
  const schedule = (callback, delay) => {
    const handle = nextHandle++;
    tasks.set(handle, { at: now + delay, callback });
    return handle;
  };
  const currentWindow = Object.assign(new EventTarget(), {
    innerHeight: 600,
    scrollY: 0,
    location: { pathname: "/" },
    setTimeout: schedule,
    clearTimeout: (handle) => tasks.delete(handle),
    requestAnimationFrame: (callback) => schedule(callback, 16),
    cancelAnimationFrame: (handle) => tasks.delete(handle),
  });
  const currentDocument = Object.assign(new EventTarget(), {
    visibilityState: hidden ? "hidden" : "visible",
    documentElement: { scrollHeight: 1600 },
  });

  const globals = {
    window: currentWindow,
    document: currentDocument,
    navigator: { globalPrivacyControl: gpc },
    performance: { now: () => now },
    crypto: { randomUUID },
    sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
    fetch: (url, request) => {
      assert.equal(url, "/api/analytics/visit");
      assert.equal(request.keepalive, true);
      assert.equal(request.credentials, "omit");
      const event = JSON.parse(request.body);
      assert.deepEqual(Object.keys(event), ["visitId", "event"]);
      events.push(event);
      return send ? send(event) : Promise.resolve({ ok: true });
    },
  };
  const original = Object.entries(globals).map(([key, value]) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    return [key, descriptor];
  });
  t.mock.method(Date, "now", () => now);
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  function advance(delta) {
    const end = now + delta;
    for (;;) {
      const pending = [...tasks.entries()].filter(([, task]) => task.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!pending) break;
      const [handle, task] = pending;
      tasks.delete(handle);
      now = task.at;
      task.callback();
    }
    now = end;
  }
  let stop;
  const loadPage = () => { stop = startVisitAnalytics(); };
  const closePage = () => { stop?.(); };
  t.after(() => {
    closePage();
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  loadPage();
  return {
    events, settle, advance, storage, loadPage, closePage,
    navigate(pathname) { currentWindow.location.pathname = pathname; },
    scroll(offset, interact = true) {
      if (interact) currentWindow.dispatchEvent(new Event("wheel"));
      currentWindow.scrollY = offset;
      currentWindow.dispatchEvent(new Event("scroll"));
      advance(16);
    },
    setVisible(visible) {
      currentDocument.visibilityState = visible ? "visible" : "hidden";
      currentDocument.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

test("brief visits stay as views and locale navigation preserves the tab visit", async (t) => {
  const page = browser(t);
  await page.settle();
  assert.equal(page.events.length, 1);
  const [initial] = page.events;
  assert.equal(initial.event, "view");
  assert.equal(analyticsVisitId(), initial.visitId);
  page.scroll(100);
  page.advance(3000);
  page.closePage();
  page.loadPage();
  await page.settle();
  assert.deepEqual(page.events, [initial]);
  assert.equal(analyticsVisitId(), initial.visitId);
  page.advance(30 * 60_000);
  page.scroll(100);
  await page.settle();
  assert.equal(page.events.length, 2);
  assert.equal(page.events[1].event, "view");
  assert.notEqual(page.events[1].visitId, initial.visitId);
});

test("deep scrolling can report engagement while a view report is still in flight", async (t) => {
  let settleView;
  const page = browser(t, {
    send(event) {
      if (event.event === "view") return new Promise((resolve) => { settleView = resolve; });
      return Promise.resolve({ ok: true });
    },
  });
  page.scroll(900, false);
  assert.deepEqual(page.events.map(({ event }) => event), ["view"]);
  page.scroll(800);
  assert.deepEqual(page.events.map(({ event }) => event), ["view", "engaged"]);
  assert.equal(page.events[1].visitId, page.events[0].visitId);
  await page.settle();
  settleView({ ok: true });
  await page.settle();
  page.closePage();
  page.loadPage();
  page.scroll(900);
  await page.settle();
  assert.equal(page.events.length, 2);
});

test("route scroll restoration is ignored until input on the new page", async (t) => {
  const page = browser(t);
  await page.settle();
  page.scroll(150);
  page.navigate("/privacy");
  page.scroll(850, false);
  assert.deepEqual(page.events.map(({ event }) => event), ["view"]);
  page.scroll(900);
  await page.settle();
  assert.deepEqual(page.events.map(({ event }) => event), ["view", "engaged"]);
  assert.equal(page.events[1].visitId, page.events[0].visitId);
});

test("moderate scroll qualifies only after 45 cumulative visible seconds", async (t) => {
  const page = browser(t, { hidden: true });
  assert.equal(page.events.length, 0);
  assert.equal(analyticsVisitId(), undefined);
  page.setVisible(true);
  await page.settle();
  page.scroll(350);
  page.advance(20_000);
  page.setVisible(false);
  page.advance(50_000);
  assert.deepEqual(page.events.map(({ event }) => event), ["view"]);
  page.setVisible(true);
  page.advance(25_000);
  await page.settle();
  assert.deepEqual(page.events.map(({ event }) => event), ["view", "engaged"]);
});

test("Global Privacy Control skips analytics storage, events, and booking attribution", (t) => {
  const page = browser(t, { gpc: true });
  page.scroll(900);
  page.advance(45_000);
  assert.equal(page.storage.size, 0);
  assert.equal(page.events.length, 0);
  assert.equal(analyticsVisitId(), undefined);
});
