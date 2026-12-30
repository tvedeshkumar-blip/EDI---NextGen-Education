let messageCounter = 0;

export function createMessageId(prefix = "msg") {
  messageCounter += 1;
  return `${prefix}-${Date.now()}-${messageCounter}`;
}

export const WELCOME_MESSAGE = {
  id: "welcome",
  sender: "ai",
  text: `Hello! I am your **NextGen Engineering AI Assistant**.
I can help you understand semiconductor physics, decode pinouts, design breadboard circuits, troubleshoot failing experiments, and suggest capstone projects.

Try asking:
- *"What can I build with an ultrasonic sensor?"*
- *"Explain ESP32 Wi-Fi telemetry with Firebase"*
- *"Why does my LED burn out without a resistor?"*`,
  related: null
};

export function createInitialMessages(initialQuery) {
  const trimmed = (initialQuery || "").trim();
  if (!trimmed) {
    return [WELCOME_MESSAGE];
  }
  return [
    WELCOME_MESSAGE,
    {
      id: "initial-user",
      sender: "user",
      text: trimmed
    }
  ];
}

export function appendInitialQueryResponse(prevMessages, query, response) {
  const trimmed = (query || "").trim();
  const hasUserMsg = prevMessages.some(
    (m) => m.sender === "user" && m.text === trimmed
  );
  const next = hasUserMsg
    ? prevMessages
    : [
        ...prevMessages,
        {
          id: createMessageId("initial-user"),
          sender: "user",
          text: trimmed
        }
      ];

  return [
    ...next,
    {
      id: createMessageId("initial-ai"),
      sender: "ai",
      text: response.text,
      related: response.related ?? null
    }
  ];
}
