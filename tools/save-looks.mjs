// /tools/looks.html?save 가 보내는 귤 그림을 src/looks/ 에 저장한다. 다 받으면 저절로 꺼진다
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { looks } from '../src/looks.js';
const got = new Map(), all = Object.keys(looks);
const server = createServer(async (req, res) => {
  const id = req.url.slice(1), parts = []; for await (const p of req) parts.push(p);
  if (req.method === 'POST' && looks[id]) got.set(id, Buffer.concat(parts));
  res.end(); if (got.size < all.length) return;
  // 하나씩 저장하면 그때마다 개발 서버가 페이지를 새로 고쳐 버리므로 다 모아서 쓴다
  mkdirSync('src/looks', { recursive: true }); for (const [k, v] of got) writeFileSync(`src/looks/${k}.webp`, v);
  console.log(`${got.size}개 저장`); server.close(); process.exit();
}).listen(5199, 'localhost');
