const PATHS = {
  maker: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20c.5-4 3.5-6 7.5-6s7 2 7.5 6",
  mail: "M3.5 6h17v12.5h-17zM4 6.6l8 6.4 8-6.4",
  telegram: "M20.5 4.5L3.5 11.2l5.6 2L11.4 20l3.1-4 4.2 3.1zM9.1 13.2l8.2-6.1",
  linkedin: "M4.5 4.5h15v15h-15zM8.2 10.6v5.6M8.2 7.8v.1M11.6 16.2v-5.6M11.6 13c0-1.6 1-2.5 2.3-2.5s2.1 1 2.1 2.5v3.2",
  home: "M4 11.2L12 4.4l8 6.8M6 9.8v10h12v-10M10 19.8v-5.6h4v5.6",
  today: "M12 6.8C10 5.4 7 4.8 3.5 4.8v12.7c3.5 0 6.5.6 8.5 2 2-1.4 5-2 8.5-2V4.8c-3.5 0-6.5.6-8.5 2zM12 6.8v12.7",
  library: "M4 4.5h4.2v15H4zM8.2 7.5h4.2v12H8.2zM14 7.3l3.8-1 3.4 12.3-3.8 1z",
  plan: "M4 5.8h16v13.7H4zM4 10h16M8.5 3.5v4M15.5 3.5v4M8 14h3",
  notebook: "M6 3.8h9.5L19 7.3v13H6zM15 4v3.8h4M9.5 12h6M9.5 15.8h4",
  plus: "M12 5v14M5 12h14",
  search: "M10.8 4.5a6.3 6.3 0 1 1 0 12.6 6.3 6.3 0 0 1 0-12.6zM15.4 15.4l4.4 4.4",
  settings: "M4 7.5h8M17.5 7.5H20M4 16.5h2.5M12 16.5h8M14.7 5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM9.2 14a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  back: "M14.5 5.5L8 12l6.5 6.5",
  next: "M9.5 5.5L16 12l-6.5 6.5",
  down: "M5.5 9.5L12 16l6.5-6.5",
  close: "M6 6l12 12M18 6L6 18",
  edit: "M4.5 19.5l1-4.2L16 4.8l3.2 3.2L8.7 18.5zM13.8 7l3.2 3.2",
  more: "M5.5 12h.01M12 12h.01M18.5 12h.01",
  arrange: "M4 6.5h16M7 12h10M10 17.5h4",
  read: "M7 4.5h10v15.5l-5-4-5 4z",
  sky: "M12 3l1.7 6.3L20 11l-6.3 1.7L12 19l-1.7-6.3L4 11l6.3-1.7zM18.6 16.4v4M16.6 18.4h4",
  hall: "M3.5 9L12 4l8.5 5zM5 20.2h14M6.8 9v8.6M10.3 9v8.6M13.7 9v8.6M17.2 9v8.6M4.6 17.8h14.8",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === "more" ? 3 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
