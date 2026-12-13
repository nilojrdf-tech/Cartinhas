/* Fio de execução do motor de férias. O servidor manda {id, op, ctx, entrada}; volta {id, res}.
   Roda num worker para que uma conta lenta nunca trave as outras telas: se passar do prazo, o
   servidor encerra este fio e abre outro. Nada fica guardado entre pedidos. */
import { parentPort } from 'node:worker_threads';
import { executa } from './ferias-operacoes.mjs';

parentPort.on('message', ({ id, op, ctx, entrada }) => {
  try { parentPort.postMessage({ id, res: executa(op, ctx, entrada) }); }
  catch (e) { parentPort.postMessage({ id, falha: String((e && e.message) || e).slice(0, 200) }); }
});
