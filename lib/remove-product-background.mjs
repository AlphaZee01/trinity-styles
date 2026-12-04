import { removeBackground } from "@imgly/background-removal-node";

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const input = Buffer.concat(chunks);

const cutout = await removeBackground(new Blob([input], { type: "image/png" }), {
  model: "small",
  proxyToWorker: false,
  output: { format: "image/png", quality: 0.9 },
});

process.stdout.write(Buffer.from(await cutout.arrayBuffer()));
