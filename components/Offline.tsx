"use client";
import { useEffect } from "react";

/** Prepare the anonymous app shell. The private study store syncs independently. */
export default function Offline() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    let alive = true;
    let reply: MessagePort | undefined;
    let registration: ServiceWorkerRegistration | undefined;
    const publish = (state: string) => {
      if (!alive) return;
      document.documentElement.dataset.offlineShell = state;
      window.dispatchEvent(new CustomEvent("shift-offline-shell", { detail: state }));
    };
    async function prepare() {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        const ready = await navigator.serviceWorker.ready;
        if (!alive || !ready.active) return;
        reply?.close();
        const channel = new MessageChannel();
        reply = channel.port1;
        reply.onmessage = event => {
          publish(event.data === "ready" ? "ready" : "unavailable");
          channel.port1.close();
        };
        ready.active.postMessage("prepare-offline", [channel.port2]);
      } catch { publish("unavailable"); }
    }
    async function preference() {
      if(localStorage.getItem("shift-offline") !== "off"){ publish("preparing"); await prepare(); return; }
      const current=await navigator.serviceWorker.getRegistration("/");
      if(current?.active?.scriptURL===location.origin+"/sw.js")await current.unregister();
      for(const name of await caches.keys())if(name.startsWith("shift-spanish-shell-"))await caches.delete(name);
      publish("disabled");
    }
    void preference();
    window.addEventListener("shift-offline-preference",preference);
    const onOnline = () => {
      if(localStorage.getItem("shift-offline")==="off")return;
      void registration?.update().catch(() => {});
      void prepare();
    };
    window.addEventListener("online", onOnline);
    return () => { window.removeEventListener("shift-offline-preference",preference); alive = false; reply?.close(); window.removeEventListener("online", onOnline); };
  }, []);
  return null;
}
