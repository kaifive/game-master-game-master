import type { TriviaContent } from "@/lib/games";

/**
 * Easy general trivia for the game previews (spec 37): no season and nothing
 * from one event. Each play draws 5 of these.
 */
export const previewTrivia: TriviaContent = {
  questionsPerPlay: 5,
  secondsPerQuestion: 10,
  questions: [
    {
      id: "planets",
      prompt: "How many planets are in our solar system?",
      choices: ["7", "8", "9", "10"],
      answer: 1,
    },
    {
      id: "largest-ocean",
      prompt: "What is the largest ocean on Earth?",
      choices: ["Atlantic", "Indian", "Arctic", "Pacific"],
      answer: 3,
    },
    {
      id: "spider-legs",
      prompt: "How many legs does a spider have?",
      choices: ["6", "8", "10", "12"],
      answer: 1,
    },
    {
      id: "red-planet",
      prompt: "Which planet is known as the Red Planet?",
      choices: ["Venus", "Jupiter", "Mars", "Saturn"],
      answer: 2,
    },
    {
      id: "water-boils",
      prompt: "At sea level, water boils at how many degrees Celsius?",
      choices: ["50", "90", "100", "120"],
      answer: 2,
    },
    {
      id: "hexagon",
      prompt: "How many sides does a hexagon have?",
      choices: ["5", "6", "7", "8"],
      answer: 1,
    },
    {
      id: "fastest-land",
      prompt: "What is the fastest land animal?",
      choices: ["Cheetah", "Lion", "Horse", "Gazelle"],
      answer: 0,
    },
    {
      id: "rainbow",
      prompt: "How many colors are in a rainbow?",
      choices: ["5", "6", "7", "8"],
      answer: 2,
    },
    {
      id: "tallest-animal",
      prompt: "What is the tallest animal?",
      choices: ["Elephant", "Giraffe", "Camel", "Moose"],
      answer: 1,
    },
    {
      id: "piano-keys",
      prompt: "How many keys does a standard piano have?",
      choices: ["66", "76", "88", "100"],
      answer: 2,
    },
    {
      id: "largest-planet",
      prompt: "What is the largest planet in our solar system?",
      choices: ["Saturn", "Neptune", "Earth", "Jupiter"],
      answer: 3,
    },
    {
      id: "frozen-water",
      prompt: "What do you call frozen water?",
      choices: ["Steam", "Ice", "Fog", "Dew"],
      answer: 1,
    },
    {
      id: "bees-make",
      prompt: "What do bees make?",
      choices: ["Milk", "Silk", "Honey", "Wax only"],
      answer: 2,
    },
    {
      id: "minutes-hour",
      prompt: "How many minutes are in an hour?",
      choices: ["30", "60", "90", "100"],
      answer: 1,
    },
    {
      id: "primary-colors",
      prompt: "Which of these is a primary color of paint?",
      choices: ["Green", "Orange", "Blue", "Purple"],
      answer: 2,
    },
    {
      id: "continents",
      prompt: "How many continents are there?",
      choices: ["5", "6", "7", "8"],
      answer: 2,
    },
    {
      id: "octopus-arms",
      prompt: "How many arms does an octopus have?",
      choices: ["6", "8", "10", "12"],
      answer: 1,
    },
    {
      id: "sun-is",
      prompt: "What is the Sun?",
      choices: ["A planet", "A star", "A moon", "A comet"],
      answer: 1,
    },
    {
      id: "soccer-team",
      prompt: "How many players does a soccer team have on the field?",
      choices: ["9", "10", "11", "12"],
      answer: 2,
    },
    {
      id: "gold-symbol",
      prompt: "What is the chemical symbol for gold?",
      choices: ["Go", "Gd", "Au", "Ag"],
      answer: 2,
    },
  ],
};
