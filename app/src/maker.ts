import type { IconName } from "./components/Icon.tsx";

/** Who made this, in their own words. It is the only thing in the app that is about a person other than the reader. */
export const MAKER = {
  signature: "Liul J.",
  name: "Liul J. Teshome",
  about: "Curious Explorer",
  reach: [
    ["mail", "Email", "liuljima1896@gmail.com", "mailto:liuljima1896@gmail.com"],
    ["telegram", "Telegram", "@Engineer_Liul_J", "https://t.me/Engineer_Liul_J"],
    ["linkedin", "LinkedIn", "in/liul-j-teshome", "https://www.linkedin.com/in/liul-j-teshome"],
  ] satisfies [IconName, string, string, string][],
};
