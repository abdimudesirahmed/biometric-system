const cluster = require('cluster');
const os = require('os');

if (cluster.isMaster) {
  const numCPUs = Number(process.env.WEB_CONCURRENCY) || os.cpus().length;
  console.log(`Master process ${process.pid} starting ${numCPUs} workers`);

  for (let i = 0; i < numCPUs; i += 1) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    console.warn(`Worker ${worker.process.pid} exited (code=${code}, signal=${signal}), starting a new worker`);
    cluster.fork();
  });
} else {
  // Worker processes run the existing server entrypoint
  require('./index');
}
