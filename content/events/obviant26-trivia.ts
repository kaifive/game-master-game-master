import type { TriviaContent } from "@/lib/games";

/**
 * Obviant trivia for the arcade (Khai, 2026-12-20: "research for the trivia
 * questions"). From public reporting: the June 2025 seed round (Business Wire,
 * Defense News) and the company's own description. Each player gets 5 of 10.
 */
export const obviantTrivia: TriviaContent = {
  questionsPerPlay: 5,
  secondsPerQuestion: 12,
  questions: [
    {
      id: "what-data",
      prompt: "What kind of data does Obviant's platform bring together?",
      choices: [
        "Weather forecasts",
        "Defense acquisition, contracting and budgeting",
        "Sports statistics",
        "Shipping and freight",
      ],
      answer: 1,
    },
    {
      id: "founded",
      prompt: "In what year was Obviant founded?",
      choices: ["2017", "2019", "2021", "2023"],
      answer: 2,
    },
    {
      id: "seed-size",
      prompt: "How much did Obviant raise in its seed round in June 2025?",
      choices: ["$2.5 million", "$7.1 million", "$15 million", "$40 million"],
      answer: 1,
    },
    {
      id: "seed-lead",
      prompt: "Which firm led Obviant's seed round?",
      choices: ["Sequoia Capital", "Andreessen Horowitz", "Shield Capital", "In-Q-Tel"],
      answer: 2,
    },
    {
      id: "team-size",
      prompt: "About how many people were on Obviant's team when it raised its seed round?",
      choices: ["7", "25", "60", "150"],
      answer: 0,
    },
    {
      id: "ceo",
      prompt: "Who is Obviant's co-founder and CEO?",
      choices: ["Brendan Karp", "Palmer Luckey", "Alex Karp", "Elon Musk"],
      answer: 0,
    },
    {
      id: "sources",
      prompt: "Which of these does Obviant pull in to build its picture of defense spending?",
      choices: [
        "Movie scripts",
        "Budget justification books and Congressional reports",
        "Restaurant reviews",
        "Social media trends",
      ],
      answer: 1,
    },
    {
      id: "diu",
      prompt: "In defense tech, what does DIU stand for?",
      choices: [
        "Defense Innovation Unit",
        "Department of Integrated Units",
        "Data Intelligence Union",
        "Defense Inventory Utility",
      ],
      answer: 0,
    },
    {
      id: "ota",
      prompt: "A prototype award like Obviant's from DIU uses an OTA. What does OTA stand for?",
      choices: [
        "Official Tender Agreement",
        "Other Transaction Authority",
        "Open Technology Award",
        "Operational Test Approval",
      ],
      answer: 1,
    },
    {
      id: "goal",
      prompt:
        "Obviant's CEO describes the goal as building a single ___ for defense acquisition information.",
      choices: ["Social network", "Source of truth", "Marketplace", "Video game"],
      answer: 1,
    },
  ],
};
