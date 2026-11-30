// Sample answers used when no ANTHROPIC_API_KEY is set, so the app can be tried without a key.

export function demoStudySet() {
  return {
    title: "Sample: Photosynthesis",
    summary:
      "This is demo mode, so Study Buddy is showing a sample study set instead of reading your notes. Add an Anthropic API key to .env to use your own material.\n\nPhotosynthesis is how plants, algae and some bacteria turn light energy into chemical energy. In the chloroplasts, light-dependent reactions split water and make ATP and NADPH, releasing oxygen. The Calvin cycle then uses that ATP and NADPH to fix carbon dioxide into glucose.",
    keyPoints: [
      "Photosynthesis converts light energy into chemical energy stored in glucose.",
      "It happens in chloroplasts, which contain the green pigment chlorophyll.",
      "Light-dependent reactions take place in the thylakoid membranes and release oxygen.",
      "The Calvin cycle happens in the stroma and fixes CO2 into sugar.",
      "The overall equation is 6CO2 + 6H2O + light → C6H12O6 + 6O2.",
    ],
    flashcards: [
      { front: "Where does photosynthesis happen?", back: "In the chloroplasts of plant cells." },
      { front: "What pigment absorbs light?", back: "Chlorophyll, mostly absorbing red and blue light." },
      { front: "What gas is released?", back: "Oxygen, from splitting water molecules." },
      { front: "What does the Calvin cycle produce?", back: "G3P, which is used to build glucose." },
      { front: "What are the inputs of photosynthesis?", back: "Carbon dioxide, water and light energy." },
      { front: "Where do the light-dependent reactions occur?", back: "In the thylakoid membranes." },
    ],
    quiz: [
      {
        question: "Which part of the chloroplast hosts the Calvin cycle?",
        options: ["Thylakoid membrane", "Stroma", "Cell wall", "Nucleus"],
        answerIndex: 1,
        explanation: "The Calvin cycle runs in the stroma, the fluid around the thylakoids.",
      },
      {
        question: "Where does the oxygen released by photosynthesis come from?",
        options: ["Carbon dioxide", "Glucose", "Water", "Chlorophyll"],
        answerIndex: 2,
        explanation: "Oxygen comes from splitting water molecules in the light-dependent reactions.",
      },
      {
        question: "What do the light-dependent reactions supply to the Calvin cycle?",
        options: ["Glucose and oxygen", "ATP and NADPH", "CO2 and water", "Starch"],
        answerIndex: 1,
        explanation: "ATP and NADPH carry the energy the Calvin cycle needs to fix carbon.",
      },
    ],
  };
}

export function demoChatReply(question) {
  return `**Demo mode:** I can't read your notes yet because no API key is set. You asked: "${question.slice(0, 120)}"

Add your Anthropic API key to a \`.env\` file (see the README) and restart the server, and I'll answer from your own material.

Quick check: can you name the two stages of photosynthesis?`;
}
