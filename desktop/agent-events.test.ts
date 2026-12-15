import { describe, expect, test } from 'vitest'
import { parseClaude, parseCodex } from './agent-events'

describe('Claude Code', () => {
  test('streams text, and reports tools with short paths', () => {
    expect(
      parseClaude({
        type: 'stream_event',
        event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hi' } },
      }),
    ).toEqual([{ type: 'delta', text: 'Hi' }])
    expect(
      parseClaude({
        type: 'assistant',
        parent_tool_use_id: null,
        message: {
          content: [
            // Already streamed, so it must not appear twice.
            { type: 'text', text: 'Hi' },
            {
              type: 'tool_use',
              id: 't1',
              name: 'Edit',
              input: { file_path: '/Users/me/protoling/projects/orbit/app/index.tsx' },
            },
          ],
        },
      }),
    ).toEqual([{ type: 'tool', id: 't1', label: 'Edit', detail: 'orbit/app/index.tsx' }])
  })

  test('reports refused tools and failed runs', () => {
    expect(
      parseClaude({
        type: 'user',
        message: {
          content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true }],
        },
      }),
    ).toEqual([{ type: 'tool-end', id: 't1', failed: true }])
    expect(
      parseClaude({ type: 'result', is_error: true, result: 'Please run /login' }),
    ).toEqual([{ type: 'error', message: 'Please run /login' }])
  })

  test('hides what subagents do', () => {
    expect(
      parseClaude({
        type: 'assistant',
        parent_tool_use_id: 't0',
        message: { content: [] },
      }),
    ).toEqual([])
  })
})

describe('Codex', () => {
  test('unwraps shell commands', () => {
    expect(
      parseCodex({
        type: 'item.started',
        item: { id: 'i1', type: 'command_execution', command: "/bin/zsh -lc 'ls app'" },
      }),
    ).toEqual([{ type: 'tool', id: 'i1', label: 'Run', detail: 'ls app' }])
  })

  test('treats error items as warnings, and failed turns as errors', () => {
    expect(
      parseCodex({ type: 'item.completed', item: { type: 'error', message: 'minor' } }),
    ).toEqual([])
    expect(parseCodex({ type: 'turn.failed', error: { message: 'No quota' } })).toEqual([
      { type: 'error', message: 'No quota' },
    ])
  })
})
