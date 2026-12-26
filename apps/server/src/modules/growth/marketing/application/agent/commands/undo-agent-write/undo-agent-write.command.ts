import { Command } from '@nestjs/cqrs';
import type { AgentUndo } from '../../../../domain/agent/agent-write.js';

/** Takes one write of the agent back. Always allowed, and safe to repeat. Answers with one line for its record. */
export class UndoAgentWriteCommand extends Command<string> {
  constructor(readonly undo: AgentUndo) {
    super();
  }
}
