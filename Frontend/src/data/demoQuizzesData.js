// NextGen Education - Synthetic Offline Demo Mode Quizzes
// Isolated from server-graded assessments (distinct IDs, questions, and answers).

export const demoQuizzesData = [
  {
    id: "demo-quiz-ohms-basics",
    title: "Demo Quiz 01: DC Circuit & Ohm's Law Sandbox",
    category: "DEMO ASSESSMENT",
    difficulty: "BEGINNER",
    timeLimitMin: 5,
    description: "Offline demo practice assessment covering basic DC voltage, current, and resistance relationships.",
    isDemoOnly: true,
    questions: [
      {
        id: "dq1-1",
        question: "If a 9V battery drives 0.03A (30mA) through a single load resistor, what is the resistor value?",
        type: "mcq",
        options: ["150 Ω", "300 Ω", "450 Ω", "900 Ω"],
        correctIndex: 1,
        explanation: "By Ohm's Law, R = V / I = 9V / 0.03A = 300 Ω.",
        hint: "Divide voltage by current in amperes."
      },
      {
        id: "dq1-2",
        question: "True or False: Connecting two identical 1kΩ resistors in series yields an equivalent resistance of 2kΩ.",
        type: "true_false",
        options: ["True", "False"],
        correctIndex: 0,
        explanation: "Series resistances add directly: R_eq = 1kΩ + 1kΩ = 2kΩ.",
        hint: "Current flows sequentially through both resistors."
      },
      {
        id: "dq1-3",
        question: "Which instrument setting should be used to measure DC voltage across a benchtop breadboard rail?",
        type: "mcq",
        options: ["Ammeter in series", "Voltmeter in parallel", "Ohmmeter while powered", "Continuity buzzer"],
        correctIndex: 1,
        explanation: "Voltage is measured across two nodes in parallel using the DC Volts (V⎓) range.",
        hint: "Never measure resistance or continuity on a live powered circuit."
      }
    ]
  },
  {
    id: "demo-quiz-digital-gates",
    title: "Demo Quiz 02: Digital Logic & Microcontrollers Sandbox",
    category: "DEMO ASSESSMENT",
    difficulty: "BEGINNER",
    timeLimitMin: 5,
    description: "Offline demo practice assessment covering basic Boolean logic gates and GPIO pin states.",
    isDemoOnly: true,
    questions: [
      {
        id: "dq2-1",
        question: "A 2-input NAND gate outputs LOW (0) only when:",
        type: "mcq",
        options: ["Both inputs are LOW", "One input is HIGH", "Both inputs are HIGH", "Inputs are floating"],
        correctIndex: 2,
        explanation: "NAND is NOT-AND: only when A=1 and B=1 does AND=1, making NAND=0.",
        hint: "Invert the truth table of a standard AND gate."
      },
      {
        id: "dq2-2",
        question: "Why is a pull-down resistor connected to a microcontroller digital input pin with a mechanical push-button?",
        type: "mcq",
        options: [
          "To increase clock frequency",
          "To prevent a floating undefined state when the button is open",
          "To convert AC to DC",
          "To boost output current"
        ],
        correctIndex: 1,
        explanation: "A pull-down resistor holds the pin at a defined 0V logic LOW until the button connects it to VCC.",
        hint: "Unconnected CMOS inputs pick up ambient electrical noise."
      },
      {
        id: "dq2-3",
        question: "True or False: Duty cycle in PWM represents the percentage of time a signal stays HIGH during one period.",
        type: "true_false",
        options: ["True", "False"],
        correctIndex: 0,
        explanation: "Duty cycle = (t_on / T_period) × 100%, controlling average power delivered to a load.",
        hint: "50% duty cycle means equal HIGH and LOW durations."
      }
    ]
  },
  {
    id: "demo-quiz-rc-filters",
    title: "Demo Quiz 03: RC Timing & Signal Conditioning Sandbox",
    category: "DEMO ASSESSMENT",
    difficulty: "INTERMEDIATE",
    timeLimitMin: 5,
    description: "Offline demo practice assessment covering RC time constants and passive filtering.",
    isDemoOnly: true,
    questions: [
      {
        id: "dq3-1",
        question: "What is the time constant τ = R × C for a 100 kΩ resistor and a 10 µF capacitor?",
        type: "mcq",
        options: ["0.1 seconds", "1.0 second", "10 seconds", "100 milliseconds"],
        correctIndex: 1,
        explanation: "τ = 100,000 Ω × 0.000010 F = 1.0 second.",
        hint: "Multiply 10^5 ohms by 10^-5 farads."
      },
      {
        id: "dq3-2",
        question: "A passive RC low-pass filter attenuates:",
        type: "mcq",
        options: ["DC signals", "Low-frequency signals", "High-frequency signals above cutoff", "All frequencies equally"],
        correctIndex: 2,
        explanation: "At high frequencies, capacitor reactance Xc decreases and shunts signals to ground.",
        hint: "Capacitor impedance Xc = 1 / (2πfC) drops as frequency rises."
      },
      {
        id: "dq3-3",
        question: "True or False: Electrolytic capacitors are polarized and must respect positive/negative terminal orientation.",
        type: "true_false",
        options: ["True", "False"],
        correctIndex: 0,
        explanation: "Reversing polarity on an electrolytic capacitor can damage the dielectric and cause failure.",
        hint: "Check the negative stripe on the capacitor body."
      }
    ]
  }
];
