/** เบราว์เซอร์ส่งสัญญาณว่าติดตั้งแอปได้ครั้งเดียวหลังเปิดเว็บ จึงต้องเก็บไว้ให้หน้าตั้งค่าใช้ทีหลัง */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<unknown>;
}

let saved: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallPrompt | null) => { saved = next; listeners.forEach((tell) => tell()); };

export function watchInstallPrompt() {
  const keep = (event: Event) => set(event as InstallPrompt);
  const done = () => set(null);
  window.addEventListener("beforeinstallprompt", keep);
  window.addEventListener("appinstalled", done);
  return () => {
    window.removeEventListener("beforeinstallprompt", keep);
    window.removeEventListener("appinstalled", done);
  };
}

export const canInstall = () => saved !== null;
export function onInstallChange(tell: () => void) {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
}

export async function askInstall() {
  const prompt = saved;
  if (!prompt) return;
  await prompt.prompt();
  await prompt.userChoice;
  set(null);
}
