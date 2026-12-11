// Namuna test (mualliflik huquqi bilan himoyalanmagan, o'zimiz yozgan qisqa kontent).
// Barcha savol turlarini sinab ko'rish uchun. Haqiqiy Cambridge testlari kontent paneli orqali kiritiladi.

export const MAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" font-family="Arial" font-size="16">
<rect width="800" height="450" fill="#eaf4fb"/>
<circle cx="90" cy="80" r="42" fill="#f6c343"/><text x="66" y="86">Sun</text>
<ellipse cx="420" cy="90" rx="110" ry="42" fill="#fff" stroke="#8aa"/><text x="392" y="96">Cloud</text>
<polygon points="520,400 680,150 800,400" fill="#9aa88f"/><text x="650" y="330">Mountain</text>
<rect x="0" y="360" width="520" height="90" fill="#5b9bd5"/><text x="40" y="415" fill="#fff">Sea</text>
<path d="M150 340 C170 260 240 190 320 130" fill="none" stroke="#c33" stroke-width="3" stroke-dasharray="8 6"/>
<path d="M530 110 L640 180" fill="none" stroke="#335" stroke-width="3" stroke-dasharray="8 6"/>
<path d="M640 300 C560 350 500 360 440 372" fill="none" stroke="#147" stroke-width="3" stroke-dasharray="8 6"/>
</svg>`;

export const CHART_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" font-family="Arial" font-size="14">
<rect width="640" height="380" fill="#fff"/>
<text x="320" y="24" text-anchor="middle" font-size="16" font-weight="bold">Students using each way of travelling to school (%)</text>
<line x1="70" y1="320" x2="610" y2="320" stroke="#333"/><line x1="70" y1="50" x2="70" y2="320" stroke="#333"/>
${[0, 10, 20, 30, 40, 50].map((v) => `<text x="60" y="${324 - v * 5}" text-anchor="end">${v}</text><line x1="70" y1="${320 - v * 5}" x2="610" y2="${320 - v * 5}" stroke="#ddd"/>`).join('')}
${[['Walking', 30, 22], ['Bicycle', 12, 28], ['Bus', 38, 35], ['Car', 20, 15]]
  .map(([n, a, b], i) => `<rect x="${110 + i * 125}" y="${320 - a * 5}" width="36" height="${a * 5}" fill="#4f81bd"/><rect x="${150 + i * 125}" y="${320 - b * 5}" width="36" height="${b * 5}" fill="#f79646"/><text x="${148 + i * 125}" y="342" text-anchor="middle">${n}</text>`)
  .join('')}
<rect x="440" y="40" width="14" height="14" fill="#4f81bd"/><text x="460" y="52">2015</text>
<rect x="520" y="40" width="14" height="14" fill="#f79646"/><text x="540" y="52">2025</text>
</svg>`;

export const LISTENING_SCRIPTS = [
  `Part one. You will hear a telephone conversation between a student and a librarian about joining the city library. First, you have some time to look at questions one to five. Now listen carefully and answer questions one to five.
Good morning, Riverside Library. How can I help you? Hello, I would like to join the library, please. Certainly. Can I take your surname? Yes, it is Hartley. That is H, A, R, T, L, E, Y. Thank you. And what is your address? I live at fourteen Mill Lane. Fourteen Mill Lane. And what subject do you study? I am studying chemistry at the university. Good. Student membership costs twelve pounds a year. That is fine. When can I collect my card? Your card will be ready on Thursday. You can collect it from the front desk. Thank you very much.
That is the end of part one.`,
  `Part two. You will hear a volunteer talking about a community garden. Look at questions six to nine. Now listen and answer questions six to nine.
Welcome, everyone, to the Oakfield community garden. The garden first opened in two thousand and nineteen, on land that used to be a car park. Our volunteers come whenever they can, but most of them meet here on Saturday mornings, when we share tools and plan the week. I am pleased to say that two things are new this year. First, we have built a greenhouse, so that we can grow tomatoes much earlier. Second, we now keep beehives at the far end of the garden, and we hope to sell our own honey next summer. We talked about a pond and a small cafe, but those are plans for the future.
That is the end of part two.`,
  `Part three. You will hear two students discussing three books for their geography project. Look at questions ten to twelve. Now listen and answer questions ten to twelve.
So, have you looked at the reading list? Yes. I started with Modern Cities. I really liked it, because it has very useful examples from real towns. I agree. What about Urban Futures? I was disappointed. It was written thirty years ago, and it is clearly out of date now. That is a shame. And The Green Town? The ideas are interesting, but honestly it is far too long. Six hundred pages! I only read the first half.
That is the end of part three.`,
  `Part four. You will hear part of a lecture about the water cycle. Look at questions thirteen to sixteen. Now listen and answer questions thirteen to sixteen.
Today we look at how water moves around our planet. Look at the diagram. Energy from the sun heats the sea, and water rises into the air as vapour. This first stage, shown by the line rising from the sea, is called evaporation. High in the sky the vapour cools and forms clouds. Then, over the mountain, water falls back to the ground as rain or snow. We call this precipitation. Finally, the water runs down the mountain side and back to the sea, and this last stage is known as collection. One more fact for your notes. Most of the fresh water on Earth is not in rivers or lakes. About sixty nine per cent of it is stored in glaciers and ice.
That is the end of part four. You now have two minutes to check your answers.`,
];

export function demoSections(media) {
  const listening = {
    parts: [
      {
        title: 'Part 1', audio: media.audio?.[0]?.id || '', audioDuration: media.audio?.[0]?.duration || 0, transcript: LISTENING_SCRIPTS[0],
        groups: [
          {
            id: 'l1', type: 'completion', subtype: 'form', maxWords: 2,
            instructions: 'Complete the form below.\nWrite **NO MORE THAN TWO WORDS AND/OR A NUMBER** for each answer.',
            title: 'Riverside Library — Membership Form',
            body: '<table><tr><td>Surname</td><td>[[Hartley]]</td></tr><tr><td>Address</td><td>[[14|fourteen]] Mill Lane</td></tr><tr><td>Subject of study</td><td>[[chemistry]]</td></tr><tr><td>Cost of membership</td><td>£ [[12|twelve]] a year</td></tr><tr><td>Card ready on</td><td>[[Thursday]]</td></tr></table>',
          },
        ],
      },
      {
        title: 'Part 2', audio: media.audio?.[1]?.id || '', audioDuration: media.audio?.[1]?.duration || 0, transcript: LISTENING_SCRIPTS[1],
        groups: [
          {
            id: 'l2', type: 'mcq', instructions: 'Choose the correct letter, **A**, **B** or **C**.',
            questions: [
              { text: 'The community garden opened in', options: ['2015', '2019', '2021'], answer: 'B' },
              { text: 'Most volunteers meet on', options: ['weekday evenings', 'Saturday mornings', 'Sunday afternoons'], answer: 'B' },
            ],
          },
          {
            id: 'l3', type: 'mcq_multi', instructions: 'Choose **TWO** letters, **A–E**.',
            text: 'Which TWO features are new in the garden this year?',
            options: ['a pond', 'a greenhouse', 'a tool shed', 'beehives', 'a café'], answers: ['B', 'D'],
          },
        ],
      },
      {
        title: 'Part 3', audio: media.audio?.[2]?.id || '', audioDuration: media.audio?.[2]?.duration || 0, transcript: LISTENING_SCRIPTS[2],
        groups: [
          {
            id: 'l4', type: 'matching', subtype: 'features', ui: 'select', reuse: false,
            instructions: 'What opinion do the students express about each book?\nChoose the correct letter, **A–D**.',
            optionsTitle: 'Opinions', options: ['It is too long.', 'It has useful examples.', 'It is out of date.', 'It is hard to find.'],
            questions: [
              { text: 'Modern Cities', answer: 'B' },
              { text: 'Urban Futures', answer: 'C' },
              { text: 'The Green Town', answer: 'A' },
            ],
          },
        ],
      },
      {
        title: 'Part 4', audio: media.audio?.[3]?.id || '', audioDuration: media.audio?.[3]?.duration || 0, transcript: LISTENING_SCRIPTS[3],
        groups: [
          {
            id: 'l5', type: 'labelling', mode: 'bank', image: media.map,
            instructions: 'Label the diagram below.\nChoose the correct word from the box and move it into the gap.',
            bank: ['condensation', 'evaporation', 'collection', 'precipitation', 'filtration'],
            items: [{ x: 24, y: 48, answer: 'B' }, { x: 73, y: 26, answer: 'D' }, { x: 66, y: 76, answer: 'C' }],
          },
          {
            id: 'l6', type: 'completion', subtype: 'sentence', maxWords: 1,
            instructions: 'Complete the sentence below.\nWrite **ONE WORD AND/OR A NUMBER**.',
            body: 'About [[69|sixty-nine|sixty nine]] per cent of the fresh water on Earth is stored in glaciers and ice.',
          },
        ],
      },
    ],
  };

  const reading = {
    parts: [
      {
        title: 'Passage 1',
        passage: `# The Return of the Bicycle

**A** For most of the twentieth century, city planners treated the bicycle as a toy or as a vehicle for people who could not afford a car. Roads were widened, car parks multiplied, and the cyclist was slowly pushed to the edge of the street. By the 1970s, in many large cities fewer than two per cent of journeys were made by bicycle.

**B** The change began in the Netherlands. After a series of road accidents involving children, parents organised protests and demanded safer streets. The government responded by building separate cycle paths, and within twenty years cycling had become the normal way to travel short distances. Other countries watched with interest but, for a long time, did very little.

**C** Today the picture is different. Faced with traffic jams and polluted air, cities from Bogotá to Paris are investing heavily in cycling. Researchers have found that a kilometre of cycle path costs a small fraction of a kilometre of urban motorway, while the health benefits of regular cycling save public money. Shops, which once feared losing customers who arrived by car, often report higher sales when a street is opened to cyclists.

**D** Not everyone is convinced. Some drivers complain that road space has been taken from them, and delivery companies say that narrow streets make their work harder. There is also the question of weather: cycling falls sharply in cities with long, icy winters, although the Finnish city of Oulu, where paths are cleared of snow before roads, shows that this problem can be solved.`,
        groups: [
          {
            id: 'r1', type: 'matching', subtype: 'headings', ui: 'drag', reuse: false,
            instructions: 'The reading passage has four paragraphs, **A–D**.\nChoose the correct heading for each paragraph and move it into the gap.',
            optionsTitle: 'List of Headings',
            options: ['Economic arguments in favour of cycling', 'A national movement that started with families', 'The decline of the bicycle', 'New designs for faster bicycles', 'Remaining objections and one answer to them', 'How cycling is taught in schools'],
            questions: [{ text: 'Paragraph A', answer: 'iii' }, { text: 'Paragraph B', answer: 'ii' }, { text: 'Paragraph C', answer: 'i' }, { text: 'Paragraph D', answer: 'v' }],
          },
          {
            id: 'r2', type: 'tfng',
            instructions: 'Do the following statements agree with the information given in the passage?\nChoose **TRUE** if the statement agrees with the information, **FALSE** if it contradicts the information, or **NOT GIVEN** if there is no information on this.',
            questions: [
              { text: 'In the 1970s, bicycles were used for most journeys in large cities.', answer: 'FALSE' },
              { text: 'Dutch parents took action after accidents involving children.', answer: 'TRUE' },
              { text: 'Paris has built more cycle paths than Bogotá.', answer: 'NOT GIVEN' },
            ],
          },
          {
            id: 'r3', type: 'completion', subtype: 'summary',
            instructions: 'Complete the summary using the list of words, **A–E**, below.',
            title: 'The benefits of cycling',
            bank: ['sales', 'motorway', 'weather', 'health', 'customers'],
            body: 'Building a cycle path is far cheaper than building an urban [[B]]. In addition, cycling improves public [[D]], which reduces costs, and shops in streets opened to cyclists frequently see an increase in [[A]].',
          },
          {
            id: 'r4', type: 'completion', subtype: 'short', maxWords: 2,
            instructions: 'Answer the questions below.\nChoose **NO MORE THAN TWO WORDS** from the passage for each answer.',
            body: '<p>Which businesses say narrow streets make their work more difficult? [[delivery companies]]</p><p>Which city clears snow from cycle paths first? [[Oulu]]</p>',
          },
        ],
      },
      {
        title: 'Passage 2',
        passage: `# Why We Forget

**A** In 1885 the German psychologist Hermann Ebbinghaus tested his own memory by learning lists of meaningless syllables. He discovered that forgetting is fastest immediately after learning: more than half of the material had gone within an hour. His famous "forgetting curve" has been confirmed many times since.

**B** Later researchers showed that forgetting is not simply decay. The British psychologist Frederic Bartlett asked people to retell an unfamiliar folk story and found that they changed it to fit their own expectations. Memory, he argued, is a reconstruction and not a recording.

**C** More recently, the American researcher Elizabeth Loftus demonstrated that memories can be altered by the way a question is asked. Witnesses who were asked how fast two cars were going when they "smashed" into each other gave higher estimates of speed than those asked about cars that "hit" each other.

**D** Forgetting can nevertheless be slowed. Reviewing material at increasing intervals — after a day, a week and a month — is far more effective than repeating it many times in one evening. Sleep also matters: during deep sleep the brain appears to replay and strengthen what was learned during the day.`,
        groups: [
          {
            id: 'r5', type: 'matching', subtype: 'features', ui: 'select', reuse: true,
            instructions: 'Look at the following findings and the list of researchers below.\nMatch each finding with the correct researcher, **A**, **B** or **C**.',
            optionsTitle: 'List of Researchers', options: ['Hermann Ebbinghaus', 'Frederic Bartlett', 'Elizabeth Loftus'],
            questions: [
              { text: 'The wording of a question can change what a person remembers.', answer: 'C' },
              { text: 'Most forgetting happens very soon after learning.', answer: 'A' },
              { text: 'People adapt stories to match what they expect.', answer: 'B' },
            ],
          },
          {
            id: 'r6', type: 'matching', subtype: 'information', ui: 'select', reuse: true,
            instructions: 'Which paragraph contains the following information?\nChoose the correct letter, **A–D**.',
            options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
            questions: [{ text: 'a description of an experiment involving road vehicles', answer: 'C' }, { text: 'advice about how to organise revision', answer: 'D' }],
          },
          {
            id: 'r7', type: 'matching', subtype: 'endings', ui: 'drag', reuse: false,
            instructions: 'Complete each sentence with the correct ending, **A–D**, below.',
            optionsTitle: 'Endings', options: ['helps the brain to strengthen new memories.', 'used lists of syllables without meaning.', 'is less effective than spaced review.', 'was first described by Loftus.'],
            questions: [{ text: 'Ebbinghaus’s experiment', answer: 'B' }, { text: 'Repeating material many times in one evening', answer: 'C' }, { text: 'Deep sleep', answer: 'A' }],
          },
          {
            id: 'r8', type: 'ynng',
            instructions: 'Do the following statements agree with the claims of the writer?\nChoose **YES**, **NO** or **NOT GIVEN**.',
            questions: [{ text: 'Memory works like an exact recording of events.', answer: 'NO' }, { text: 'Sleep plays a part in keeping memories.', answer: 'YES' }],
          },
          {
            id: 'r9', type: 'mcq', instructions: 'Choose the correct letter, **A**, **B**, **C** or **D**.',
            questions: [{ text: 'What is the writer’s main purpose in the passage?', options: ['to criticise early memory research', 'to explain why forgetting happens and how to reduce it', 'to compare human and animal memory', 'to describe the life of Ebbinghaus'], answer: 'B' }],
          },
        ],
      },
    ],
  };

  const writing = {
    tasks: [
      {
        title: 'Task 1', minWords: 150, image: media.chart,
        prompt: 'You should spend about 20 minutes on this task.\n\n**The chart below shows the percentage of students at one school who used four different ways of travelling to school in 2015 and 2025.**\n\n**Summarise the information by selecting and reporting the main features, and make comparisons where relevant.**\n\nWrite at least 150 words.',
      },
      {
        title: 'Task 2', minWords: 250,
        prompt: 'You should spend about 40 minutes on this task.\n\nWrite about the following topic:\n\n**Some people think that schools should teach practical skills such as cooking and managing money. Others believe schools should focus only on academic subjects.**\n\n**Discuss both views and give your own opinion.**\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience.\n\nWrite at least 250 words.',
      },
    ],
  };

  const speaking = {
    parts: [
      { type: 1, questions: [{ text: 'Do you work or are you a student?' }, { text: 'What do you like most about your school?' }, { text: 'How do you usually spend your weekends?' }] },
      {
        type: 2, prepSec: 60, speakSec: 120,
        cue: '**Describe a book that you enjoyed reading.**\n\nYou should say:\n- what the book was\n- when you read it\n- what it was about\n\nand explain why you enjoyed it.',
      },
      { type: 3, questions: [{ text: 'Why do some people prefer reading on a screen to reading printed books?' }, { text: 'How might reading habits change in the future?' }] },
    ],
  };

  return { listening, reading, writing, speaking };
}
