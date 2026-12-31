import {createServer} from 'node:http';
export function createApp(){return createServer((req,res)=>res.writeHead(501).end())}
