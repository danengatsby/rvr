import { afterEach, vi } from 'vitest';

const storageState = new Map<string, string>();

const localStorageMock = {
  getItem: vi.fn((key: string) => storageState.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => {
    storageState.set(key, String(value));
  }),
  removeItem: vi.fn((key: string) => {
    storageState.delete(key);
  }),
  clear: vi.fn(() => {
    storageState.clear();
  }),
  key: vi.fn((index: number) => Array.from(storageState.keys())[index] ?? null),
  get length() {
    return storageState.size;
  },
};

vi.stubGlobal('localStorage', localStorageMock);
vi.stubGlobal('window', {
  localStorage: localStorageMock,
  location: {
    href: 'http://localhost/',
    origin: 'http://localhost',
    pathname: '/',
    search: '',
    hash: '',
  },
  history: {
    pushState: vi.fn(),
    replaceState: vi.fn(),
  },
  matchMedia: vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  confirm: vi.fn(() => true),
  atob: globalThis.atob?.bind(globalThis) ?? ((value: string) => Buffer.from(value, 'base64').toString('binary')),
});
vi.stubGlobal('document', {
  title: 'Vitest',
  visibilityState: 'hidden',
  documentElement: {
    classList: {
      add: vi.fn(),
      remove: vi.fn(),
      toggle: vi.fn(),
    },
  },
  getElementById: vi.fn(() => null),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});
vi.stubGlobal('navigator', {
  onLine: true,
  serviceWorker: {
    ready: Promise.resolve(null),
    register: vi.fn(),
    getRegistration: vi.fn(async () => null),
  },
  geolocation: {
    watchPosition: vi.fn(() => 1),
    clearWatch: vi.fn(),
  },
});
vi.stubGlobal('Notification', {
  permission: 'default',
  requestPermission: vi.fn(async () => 'default'),
});

afterEach(() => {
  storageState.clear();
  vi.clearAllMocks();
});
