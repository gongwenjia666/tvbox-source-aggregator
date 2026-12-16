// JSON 文件存储（SQLite 降级方案）

import type { Storage } from './interface';
import { readFileSync, writeFileSync, existsSync, mkdirSync, openSync, fsyncSync, closeSync, renameSync, unlinkSync } from 'fs';
import { dirname } from 'path';

export class JsonFileStorage implements Storage {
  private data: Record<string, string>;
  private filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    const dir = dirname(filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    if (existsSync(filePath)) {
      try {
        this.data = JSON.parse(readFileSync(filePath, 'utf-8'));
      } catch {
        this.data = {};
      }
    } else {
      this.data = {};
    }
  }

  async get(key: string): Promise<string | null> {
    return this.data[key] ?? null;
  }

  async put(key: string, value: string): Promise<void> {
    this.data[key] = value;
    this.writeAtomic(JSON.stringify(this.data, null, 2));
  }

  /**
   * 原子落盘：写临时文件 → fsync → rename 覆盖
   * 路由器上直接 writeFileSync 遇到掉电会留下半截 JSON，重启后数据全丢
   */
  private writeAtomic(content: string): void {
    const tmp = `${this.filePath}.tmp`;
    writeFileSync(tmp, content);
    try {
      const fd = openSync(tmp, 'r+');
      try {
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
    } catch {
      // fsync 失败不阻塞主流程，仍需完成 rename
    }
    try {
      renameSync(tmp, this.filePath);
    } catch (err) {
      try {
        unlinkSync(tmp);
      } catch {
        // ignore
      }
      throw err;
    }
  }
}
