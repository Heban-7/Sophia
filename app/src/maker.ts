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

/** Why the reading plan is the way it is. Three short answers, for anyone. */
export const IDEA: { name: string; about: string; text: string[] }[] = [
  {
    name: "The Purpose", about: "What it is for",
    text: [
      "We spend many years learning how to do one job. We spend much less time on what all of us share: being human, living with others, and finding our way in the world.",
      "This reading plan is for that part. It asks what a person should understand about life, humanity and the world before going deep into one subject.",
      "It does not replace a school or a profession. It gives them good ground to stand on.",
    ],
  },
  {
    name: "The Structure", about: "Why there are ten fields, in this order",
    text: [
      "First comes Book Zero, which is about looking for the truth instead of defending what you already believe. Then come ten fields.",
      "The order matters, because each field lights up the next. It begins inside you, with the brain and the mind. It goes on to how to live, where we come from, how we know what is true, and what people believe. It ends close to home: money, other people, and your own body.",
      "They are not ten separate subjects. They are ten views of one question: what does it mean to be human?",
    ],
  },
  {
    name: "The Spirit", about: "How to walk the path",
    text: [
      "Curiosity matters more than finishing books. Read slowly. Ask questions. Write down what you think today, and feel free to change your mind tomorrow.",
      "The plan is a starting point, not a border. When a question pulls you further than the list goes, follow it.",
      "What it hopes for is simple: to understand more deeply, think more clearly, question more honestly, and live more consciously.",
    ],
  },
];
