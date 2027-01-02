import { NextResponse } from 'next/server';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

export async function GET() {
  const path = join(process.cwd(), 'data', 'simulering.json');
  
  if (!existsSync(path)) {
    return NextResponse.json({ 
      error: 'Ingen simuleringsdata. Kör scripts/simulering.py först.',
      omgangar: 0,
      vinster: 0,
      traffprocent: 0,
      total_kostnad: 0,
      per_omgang: []
    });
  }
  
  const data = JSON.parse(readFileSync(path, 'utf-8'));
  return NextResponse.json(data);
}
