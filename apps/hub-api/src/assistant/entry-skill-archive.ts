import { crc32 } from 'node:zlib';
import { z } from 'zod';

/** Portable directory name for a published Skill, including Windows checkouts. */
export const skillIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .refine((value) => !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(value))
  .brand<'SkillDirectory'>();

/** Two bounded UTF-8 files stored without compression, timestamps or platform-specific permissions. */
export function skillArchive(
  skillId: z.infer<typeof skillIdSchema>,
  markdown: string,
  manifest: string,
): Buffer {
  const files = [
    ['SKILL.md', markdown],
    ['nova.manifest.yaml', manifest],
  ] as const;
  const entries: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [leaf, text] of files) {
    const name = Buffer.from(skillId + '/' + leaf);
    const data = Buffer.from(text);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8.
    local.writeUInt16LE(0x21, 12); // DOS date, 1980-01-01.
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    entries.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4);
    central.writeUInt32LE(offset, 42);
    directory.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const records = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(records.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...entries, records, end]);
}
