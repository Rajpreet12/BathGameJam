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

export function demoChatReply(question, interview = false) {
  if (interview) {
    return `**Demo mode:** I can't read your resume yet because no AI is connected. You asked: "${question.slice(0, 120)}"

Connect Amazon Bedrock (see the README) and I'll coach you using your real experience.

Tip: for scenario questions, use **STAR**: Situation, Task, Action, Result.`;
  }
  return `**Demo mode:** I can't read your notes yet because no AI is connected. You asked: "${question.slice(0, 120)}"

Connect Amazon Bedrock or add an Anthropic API key (see the README) and restart the server, and I'll answer from your own material.

Quick check: can you name the two stages of photosynthesis?`;
}

export function demoInterviewSet() {
  return {
    title: "Sample: Interview prep for a Junior Cloud Engineer",
    candidateSnapshot:
      "This is demo mode, so these are sample questions, not ones based on your resume. Connect Amazon Bedrock (see the README) to get questions tailored to you. In this sample, the candidate is a recent graduate with AWS projects and a part-time IT support job.",
    focusAreas: ["AWS fundamentals", "Troubleshooting under pressure", "Teamwork on projects", "Learning new tools quickly"],
    questions: [
      {
        category: "Behavioral",
        question: "Tell me about a time during your IT support job when a user was frustrated and the fix wasn't obvious. What did you do?",
        whyAsked: "They're testing how you stay calm, communicate and work through an unclear problem.",
        tips: ["Use STAR: Situation, Task, Action, Result", "Show how you kept the user informed", "End with what you learned or changed afterwards"],
        sampleAnswer:
          "In my IT support role, a lecturer couldn't connect to the projector system ten minutes before a class of [number] students. I stayed calm, set expectations, and moved them to a backup laptop so the class could start on time. Then I checked the logs and found a recent driver update had broken the display settings. I rolled it back, tested it, and wrote a short guide for the team so the next person could fix it in minutes. The result was that the class started on time and we had no repeat tickets for that issue.",
      },
      {
        category: "Situational",
        question: "Imagine the website from your AWS portfolio project suddenly goes down during a demo. Walk me through your first five minutes.",
        whyAsked: "They want to see a calm, structured approach to incidents.",
        tips: ["Start with impact and communication", "Check recent changes first", "Mention logs and metrics (for example, CloudWatch)"],
        sampleAnswer:
          "First I'd let the audience know I'm on it and switch to screenshots so the demo continues. Then I'd check what changed recently, since most outages follow a deployment. I'd look at the health checks and CloudWatch logs for errors, and if a recent change caused it, roll it back. Once it's stable, I'd note the root cause and add an alarm so I'd hear about it before users do.",
      },
      {
        category: "Technical",
        question: "Your resume mentions an S3 static site. How would you make it secure and serve it over HTTPS?",
        whyAsked: "They're checking you understand the project beyond following a tutorial.",
        tips: ["Mention blocking public bucket access", "Explain CloudFront with origin access control", "Mention an HTTPS certificate"],
        sampleAnswer:
          "I'd keep the S3 bucket private and block public access, then put CloudFront in front with origin access control so only CloudFront can read the files. For HTTPS, I'd attach a certificate and redirect HTTP to HTTPS. That way users get a secure, fast site and nobody can bypass CloudFront to reach the bucket directly.",
      },
    ],
  };
}

export function demoFeedback() {
  return {
    score: 6,
    verdict: "Demo mode: this is sample feedback, not a review of your answer. Connect Amazon Bedrock to get real feedback.",
    strengths: ["You described a real situation", "You stayed focused on the question"],
    improvements: ["Use the STAR structure so it's easy to follow", "Add a measurable result, like time saved or users helped", "Finish with what you learned"],
    improvedAnswer:
      "In my [role], [situation]. My task was to [task]. I [two or three specific actions]. As a result, [measurable result]. What I took from it was [lesson], which I now apply by [habit].",
  };
}
