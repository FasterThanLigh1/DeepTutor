import test from 'node:test'
import assert from 'node:assert/strict'
import {
  answerAttachment,
  readAnswerAttachment,
} from '../features/chat/inline-answers/answer-attachment'
import { hasAnswerMarker, splitAnswerMarkers } from '../features/chat/inline-answers/markers'

test('splits answer markers out of the surrounding prose', () => {
  const parts = splitAnswerMarkers(
    'Question one?\n\n[[answer:q1]]\n\nQuestion two?\n[[answer:q2]]\n'
  )

  assert.deepEqual(parts, [
    { type: 'text', content: 'Question one?\n\n' },
    { type: 'answer', id: 'q1' },
    { type: 'text', content: '\n\nQuestion two?\n' },
    { type: 'answer', id: 'q2' },
    { type: 'text', content: '\n' },
  ])
  assert.equal(hasAnswerMarker('no marker here'), false)
  assert.equal(hasAnswerMarker('[[answer:q3]]'), true)
})

test('places the card below a question that shares its line with the marker', () => {
  const parts = splitAnswerMarkers(
    'Intro:\n\n**[[answer:q1]]** NLP là gì?\n\n**[[answer:q2]]** Kể 3 ứng dụng.\n\n---\n'
  )

  assert.deepEqual(parts, [
    { type: 'text', content: 'Intro:\n\nNLP là gì?' },
    { type: 'answer', id: 'q1' },
    { type: 'text', content: '\n\nKể 3 ứng dụng.' },
    { type: 'answer', id: 'q2' },
    { type: 'text', content: '\n\n---\n' },
  ])
})

test('keeps the question intact however the marker is written', () => {
  const lines: [string, string][] = [
    ['[[answer:q1]] Why?', 'Why?'],
    ['Why? [[answer:q1]]', 'Why?'],
    ['**[[answer:q1]]:** Why?', 'Why?'],
    ['**[[answer:q1]] Why?**', '**Why?**'],
    ['**Why? [[answer:q1]]**', '**Why?**'],
    ['**Why?** [[answer:q1]]', '**Why?**'],
    ['- [[answer:q1]] Why?', '- Why?'],
    ['2. **[[answer:q1]]** Why?', '2. Why?'],
    ['Why [[answer:q1]] so?', 'Why so?'],
  ]
  for (const [line, question] of lines) {
    assert.deepEqual(
      splitAnswerMarkers(line),
      [
        { type: 'text', content: question },
        { type: 'answer', id: 'q1' },
      ],
      line
    )
  }
  for (const line of ['**[[answer:q1]]**', '- [[answer:q1]]', '  [[answer:q1]]  ']) {
    assert.deepEqual(splitAnswerMarkers(line), [{ type: 'answer', id: 'q1' }], line)
  }
})

test('leaves markers in code and tables as text', () => {
  for (const content of [
    '```\n[[answer:q1]]\n```\n',
    'Write `[[answer:q1]]` here.',
    '| Why? | [[answer:q1]] |\n',
  ]) {
    assert.deepEqual(splitAnswerMarkers(content), [{ type: 'text', content }])
  }
})

test('retains an opaque question anchor in pending and saved answers', () => {
  const payload = {
    question_id: 'q1',
    question: 'Why?',
    answer: 'Because.',
    source_message_id: 'pb_source',
  }
  assert.deepEqual(readAnswerAttachment(answerAttachment(payload)), payload)
  assert.deepEqual(readAnswerAttachment({
    type: 'answer',
    extracted_text: JSON.stringify(payload),
  }), payload)
})

test('round-trips an attached answer through its wire attachment', () => {
  const attachment = answerAttachment({
    question_id: 'q1',
    question: 'What is pH?',
    answer: '12.26',
    source_message_id: 7,
  })

  assert.equal(attachment.type, 'answer')
  assert.deepEqual(readAnswerAttachment(attachment), {
    question_id: 'q1',
    question: 'What is pH?',
    answer: '12.26',
    source_message_id: 7,
  })
})
