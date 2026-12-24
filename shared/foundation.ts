/**
 * The Human Foundation: the journey Sophia was made for. It is starter content, so every line can be changed in the app.
 * A field of the journey is a category with a question. `figure` is what stands for it: a statue in the hall, a light in the sky.
 */
export interface FieldSeed {
  name: string; question: string; description: string; connection: string; figure: string; color: string; motif: string;
  /** What the same field was called in earlier versions, so an older library can be brought along. */
  formerly?: string;
}
export const FIELDS: FieldSeed[] = [
  {
    name: "Book Zero", figure: "owl", color: "#C1962B", motif: "rays", formerly: "Starter",
    question: "Am I looking for the truth, or defending what I already believe?",
    description: "Before beginning the journey, develop the ability to seek truth rather than simply defend what you already believe.",
    connection: "Everything that follows depends on this: the willingness to see what is there. Take it with you to the first question, which is about the one who is looking.",
  },
  {
    name: "Brain & Neuroscience", figure: "apollo", color: "#2F7F78", motif: "arcs", formerly: "Neuroscience",
    question: "What is happening inside me?",
    description: "Explore the biological foundations of the human mind: the brain, consciousness, perception, memory, identity, and the remarkable ways our brains adapt.",
    connection: "Begin with the biological foundation of human existence. Before understanding our thoughts, emotions, and behavior, we need to understand the organ that makes much of our experience possible.",
  },
  {
    name: "Psychology & Human Nature", figure: "janus", color: "#A63A3A", motif: "circles", formerly: "Psychology",
    question: "Why do I think, feel, and behave this way?",
    description: "Move beyond the biology of the brain and explore the psychological world: emotions, happiness, cognitive biases, decision-making, human nature, and the forces that shape our behavior.",
    connection: "The brain gives rise to the mind, but understanding its biology is only the beginning. Now explore how that mind interprets the world, makes decisions, experiences happiness, and shapes the person you become.",
  },
  {
    name: "Philosophy & Meaning", figure: "philosopher", color: "#2E4A86", motif: "flutes", formerly: "Philosophy",
    question: "How should I live?",
    description: "Explore the deeper questions of existence: meaning, purpose, suffering, freedom, mortality, happiness, responsibility, and what makes a life worth living.",
    connection: "Understanding how the mind works naturally leads to a deeper question: What should I do with this life and this mind? Move from understanding human nature to reflecting on the meaning and direction of human existence.",
  },
  {
    name: "Human History", figure: "caesar", color: "#6E4A31", motif: "strata", formerly: "History",
    question: "Where did we come from?",
    description: "Explore the story of humanity, from early civilizations to the modern world. Understand how societies, cultures, religions, governments, and civilizations developed, and recognize the patterns that shaped our collective history.",
    connection: "Philosophy asks how an individual should live. History expands that perspective by showing how millions of human lives, decisions, beliefs, and ambitions shaped the world we inherited.",
  },
  {
    name: "Science & Reality", figure: "armillary", color: "#3E6A8F", motif: "stars", formerly: "Science and Reality",
    question: "How do we know what is true?",
    description: "Develop scientific thinking and intellectual curiosity. Explore evidence, skepticism, critical reasoning, the scientific method, and humanity's evolving understanding of reality. This is also where the exploration of physics, space, time, and the universe begins.",
    connection: "History shows us how humanity developed its understanding of the world. Science teaches us how to examine that understanding, challenge assumptions, and distinguish reliable knowledge from unsupported claims.",
  },
  {
    name: "Religion & Belief", figure: "veiled", color: "#7D5A8C", motif: "window", formerly: "Faith",
    question: "Why do humans believe, and what might be true?",
    description: "Explore humanity's religious and spiritual dimension. Understand the historical development of religious traditions, concepts of God, faith, spirituality, and the different ways civilizations have approached questions of transcendence and existence.",
    connection: "Science explores what can be investigated through evidence and observation. Religion introduces another dimension of human inquiry: the search for ultimate meaning, transcendence, and the divine. Explore these questions with curiosity and intellectual openness.",
  },
  {
    name: "Christianity", figure: "shepherd", color: "#1F5646", motif: "window",
    question: "What exactly is Christianity?",
    description: "Explore Christian thought, its central beliefs, theology, moral teachings, and understanding of God, Jesus Christ, salvation, and the purpose of human life. Read it alongside a serious and gradual reading of the Bible, especially the New Testament.",
    connection: "Having explored religion as a broad human phenomenon, now examine Christianity more deeply as a particular faith tradition. Move from understanding religious belief historically to understanding the foundations of the Christian faith.",
  },
  {
    name: "Economics & Money", figure: "mercury", color: "#B5602F", motif: "grid",
    question: "How does the material world work?",
    description: "Understand the economic forces shaping human civilization and everyday life: money, wealth, incentives, markets, financial decisions, scarcity, and the psychology behind economic behavior.",
    connection: "Beliefs and values influence how societies organize themselves, but material realities also shape human life. Explore how people create, exchange, preserve, and use resources, and how money influences individual choices and society.",
  },
  {
    name: "Relationships & Social Ability", figure: "pair", color: "#B0607A", motif: "weave",
    question: "How do I live well with other people?",
    description: "Explore communication, empathy, relationships, influence, cooperation, conflict, and the social skills necessary to build meaningful connections with other human beings.",
    connection: "Understanding yourself, humanity, belief, and society is incomplete without understanding the people around you. Human life is fundamentally interconnected, and the quality of our relationships profoundly shapes our experience of it.",
  },
  {
    name: "Body & Health", figure: "torso", color: "#5F7539", motif: "waves",
    question: "What is the physical organism I'm living inside?",
    description: "Understand the human body as an integrated biological system. Explore its organs, systems, physical health, biological processes, and the relationship between the body, brain, and mind.",
    connection: "The journey comes full circle. We began by exploring the brain and understanding the mind. Now we step back and examine the entire organism that makes our experience of life possible: the human body.",
  },
];

export interface BookSeed { title: string; subtitle: string; author: string; year: number; total_pages: number; field: string; description: string }
export const BOOKS: BookSeed[] = [
  { field: "Book Zero", title: "The Scout Mindset", subtitle: "Why Some People See Things Clearly and Others Don't", author: "Julia Galef", year: 2021, total_pages: 288, description: "On wanting to see what is true rather than defending what you already believe, and the habits that make it easier." },
  { field: "Brain & Neuroscience", title: "The Brain", subtitle: "The Story of You", author: "David Eagleman", year: 2015, total_pages: 280, description: "How a brain that never touches the world builds the reality, the decisions and the person you call yourself." },
  { field: "Brain & Neuroscience", title: "Livewired", subtitle: "The Inside Story of the Ever-Changing Brain", author: "David Eagleman", year: 2020, total_pages: 320, description: "The brain is not fixed. It rewires itself all through life around whatever you do with it." },
  { field: "Psychology & Human Nature", title: "The Happiness Hypothesis", subtitle: "Finding Modern Truth in Ancient Wisdom", author: "Jonathan Haidt", year: 2005, total_pages: 317, description: "Ten old ideas about living well, each checked against what psychology has since found out." },
  { field: "Psychology & Human Nature", title: "Thinking, Fast and Slow", subtitle: "", author: "Daniel Kahneman", year: 2011, total_pages: 499, description: "Two ways of thinking, one quick and one careful, and the mistakes that come from trusting the wrong one." },
  { field: "Philosophy & Meaning", title: "Man's Search for Meaning", subtitle: "", author: "Viktor E. Frankl", year: 1946, total_pages: 165, description: "A psychiatrist in the concentration camps asks what lets a person go on, and answers: a reason to." },
  { field: "Philosophy & Meaning", title: "Four Thousand Weeks", subtitle: "Time Management for Mortals", author: "Oliver Burkeman", year: 2021, total_pages: 280, description: "A life is about four thousand weeks. What changes once you stop pretending there will be time for everything?" },
  { field: "Human History", title: "A Little History of the World", subtitle: "", author: "E. H. Gombrich", year: 1936, total_pages: 284, description: "The whole story of humanity in forty short chapters, told as if to a curious child." },
  { field: "Human History", title: "The Lessons of History", subtitle: "", author: "Will and Ariel Durant", year: 1968, total_pages: 122, description: "After a lifetime of writing history, two historians ask what it all adds up to." },
  { field: "Science & Reality", title: "The Demon-Haunted World", subtitle: "Science as a Candle in the Dark", author: "Carl Sagan", year: 1995, total_pages: 457, description: "A defence of careful, skeptical thinking, and of the wonder that comes with it." },
  { field: "Science & Reality", title: "Reality Is Not What It Seems", subtitle: "The Journey to Quantum Gravity", author: "Carlo Rovelli", year: 2014, total_pages: 280, description: "From the first Greek philosophers to quantum gravity: how our picture of space, time and matter keeps being redrawn." },
  { field: "Religion & Belief", title: "A History of God", subtitle: "The 4,000-Year Quest of Judaism, Christianity and Islam", author: "Karen Armstrong", year: 1993, total_pages: 478, description: "How Jews, Christians and Muslims have understood the one God, and how that understanding has changed." },
  { field: "Christianity", title: "Mere Christianity", subtitle: "", author: "C. S. Lewis", year: 1952, total_pages: 191, description: "What Christians have held in common, explained in plain words in talks first given on wartime radio." },
  { field: "Economics & Money", title: "The Psychology of Money", subtitle: "Timeless Lessons on Wealth, Greed, and Happiness", author: "Morgan Housel", year: 2020, total_pages: 256, description: "Doing well with money has less to do with what you know than with how you behave." },
  { field: "Relationships & Social Ability", title: "How to Win Friends and Influence People", subtitle: "", author: "Dale Carnegie", year: 1936, total_pages: 283, description: "Take a real interest in other people. Everything else in the book follows from that." },
  { field: "Body & Health", title: "The Body", subtitle: "A Guide for Occupants", author: "Bill Bryson", year: 2019, total_pages: 450, description: "A tour of the thing you live in, from the outside in, with the people who worked out how it runs." },
];

/** The question that holds the ten together. Its answers are kept beside theirs. */
/** What all of it is about. The fields are ten ways of asking this. */
export const CORE_QUESTION = "What does it mean to be human?";
/** Why the reader began, in the reader's own words. */
export const VISION = [
  "I want to build what I know from the foundations, instead of picking books at random.",
  "The order matters. Each field lets me see the next one more clearly.",
  "I want to learn how to think, not simply what to think.",
  "I read slowly, question what I meet, and stay ready to change my mind.",
  "This is a starting point, not a boundary.",
];
/** What it is for. The first line, and then what it leads to. */
export const PURPOSE = ["Not to have read many books, but to", "understand more deeply,", "think more clearly,", "question more honestly,", "and live more consciously."];

export const WHOLE = "whole";
export const WHOLE_QUESTIONS = [
  "What am I?", "How does my mind work?", "What does it mean to be human?", "Where did we come from?", "What is true?", "What do we believe?", "How should we live?",
];
export const WHOLE_QUESTION = "What is worth doing with the life we have?";
