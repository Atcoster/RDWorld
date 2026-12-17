import type { PartWriters } from "./proceduralHelpers.ts";

export function buildGuaguaParts({ addBody, addTrim, addWheel }: PartWriters): void {
  // Authentic Dominican public minibus (HiAce / Coaster)
  addBody(2.00, 0.92, 5.42, 0, 0.86, 0);
  addBody(1.94, 0.14, 4.92, 0, 2.18, -0.14);
  addTrim(1.96, 0.78, 4.78, 0, 1.72, -0.14, 0x1b2530);
  addTrim(1.88, 0.74, 0.12, 0, 1.68, 2.54, 0x253646, 0.26);
  addTrim(2.03, 0.14, 5.10, 0, 1.18, -0.04, 0x1d4b96);
  addTrim(2.04, 0.08, 5.10, 0, 1.06, -0.04, 0xc22b2b);
  addTrim(1.62, 0.10, 3.20, 0, 2.30, -0.35, 0x3b4048);
  addTrim(2.04, 0.26, 0.24, 0, 0.42, 2.66, 0x202328);
  addTrim(2.04, 0.26, 0.24, 0, 0.42, -2.66, 0x202328);
  addTrim(0.24, 0.22, 0.14, 1.10, 1.48, 2.25, 0x1e2126);
  addTrim(0.24, 0.22, 0.14, -1.10, 1.48, 2.25, 0x1e2126);
  addTrim(0.38, 0.16, 0.08, 0.70, 0.76, 2.71, 0xfff4cc);
  addTrim(0.38, 0.16, 0.08, -0.70, 0.76, 2.71, 0xfff4cc);
  addTrim(0.24, 0.36, 0.08, 0.78, 0.88, -2.71, 0xa81818);
  addTrim(0.24, 0.36, 0.08, -0.78, 0.88, -2.71, 0xa81818);
  addWheel(0.95, 0.37, 1.62, 0.37, 0.27);
  addWheel(-0.95, 0.37, 1.62, 0.37, 0.27);
  addWheel(0.95, 0.37, -1.62, 0.37, 0.27);
  addWheel(-0.95, 0.37, -1.62, 0.37, 0.27);
}

export function buildBusParts({ addBody, addTrim, addWheel }: PartWriters): void {
  // OMSA Santo Domingo Transit Bus (~10.5m)
  addBody(2.50, 1.24, 10.40, 0, 1.10, 0);
  addBody(2.44, 0.22, 10.25, 0, 2.86, 0);
  addTrim(2.46, 1.06, 9.80, 0, 2.24, 0, 0x18232e);
  addTrim(2.38, 1.18, 0.14, 0, 2.10, 5.18, 0x223344, 0.06);
  addTrim(2.53, 0.26, 10.10, 0, 1.48, 0, 0x1d7a47);
  addTrim(2.53, 0.14, 10.10, 0, 1.24, 0, 0x1b4e96);
  addTrim(1.50, 0.26, 0.10, 0, 2.74, 5.20, 0xffaa22);
  addTrim(1.65, 0.28, 2.60, 0, 3.08, 1.20, 0xd4d8dc);
  addTrim(1.65, 0.28, 2.40, 0, 3.08, -2.00, 0xd4d8dc);
  addTrim(2.54, 0.32, 0.26, 0, 0.50, 5.14, 0x20242a);
  addTrim(2.54, 0.32, 0.26, 0, 0.50, -5.14, 0x20242a);
  addTrim(0.28, 0.34, 0.16, 1.36, 1.90, 4.95, 0x1e2126);
  addTrim(0.28, 0.34, 0.16, -1.36, 1.90, 4.95, 0x1e2126);
  addTrim(0.42, 0.18, 0.08, 0.90, 0.86, 5.22, 0xfff4cc);
  addTrim(0.42, 0.18, 0.08, -0.90, 0.86, 5.22, 0xfff4cc);
  addTrim(0.32, 0.36, 0.08, 0.94, 1.05, -5.22, 0xb01a1a);
  addTrim(0.32, 0.36, 0.08, -0.94, 1.05, -5.22, 0xb01a1a);
  addWheel(1.18, 0.50, 3.05, 0.50, 0.34);
  addWheel(-1.18, 0.50, 3.05, 0.50, 0.34);
  addWheel(1.18, 0.50, -2.65, 0.50, 0.38);
  addWheel(-1.18, 0.50, -2.65, 0.50, 0.38);
}

export function buildTruckParts({ addBody, addTrim, addWheel }: PartWriters): void {
  // Urban delivery box truck (~6.8m)
  addBody(2.14, 1.65, 1.90, 0, 1.46, 2.38);
  addTrim(2.04, 0.72, 0.12, 0, 1.80, 3.30, 0x22303e, 0.12);
  addTrim(2.16, 0.62, 1.20, 0, 1.80, 2.40, 0x1c242d);
  addTrim(2.32, 2.10, 4.65, 0, 1.92, -1.02, 0xe8ebee);
  addTrim(2.36, 0.14, 4.70, 0, 2.94, -1.02, 0xc4cbd2);
  addTrim(1.85, 0.34, 6.20, 0, 0.68, -0.05, 0x22262c);
  addTrim(2.22, 0.28, 0.24, 0, 0.52, 3.32, 0x20242a);
  addTrim(2.26, 0.22, 0.20, 0, 0.56, -3.32, 0x2c3038);
  addTrim(0.24, 0.34, 0.14, 1.20, 1.72, 3.02, 0x1c1f24);
  addTrim(0.24, 0.34, 0.14, -1.20, 1.72, 3.02, 0x1c1f24);
  addTrim(0.36, 0.16, 0.08, 0.80, 0.82, 3.36, 0xfff4cc);
  addTrim(0.36, 0.16, 0.08, -0.80, 0.82, 3.36, 0xfff4cc);
  addTrim(0.34, 0.16, 0.08, 0.88, 0.80, -3.36, 0xa81818);
  addTrim(0.34, 0.16, 0.08, -0.88, 0.80, -3.36, 0xa81818);
  addWheel(1.06, 0.46, 2.15, 0.46, 0.32);
  addWheel(-1.06, 0.46, 2.15, 0.46, 0.32);
  addWheel(1.06, 0.46, -1.85, 0.46, 0.36);
  addWheel(-1.06, 0.46, -1.85, 0.46, 0.36);
}
