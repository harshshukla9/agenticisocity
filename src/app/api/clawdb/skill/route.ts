/**
 * GET /api/clawdb/skill
 * Public - returns skill.md content for agent discovery.
 */

import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { join } from 'path';

export async function GET() {
  try {
    const path = join(process.cwd(), 'public', 'skill.md');
    const content = await readFile(path, 'utf-8');
    return new NextResponse(content, {
      headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    });
  } catch {
    return new NextResponse('# IsoCity Clawdbot Skill\n\nSkill documentation not found.', {
      headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    });
  }
}
