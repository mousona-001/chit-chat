import { io } from 'socket.io-client';

export const connectWS = (token, port = 4600) => {
    return io(`http://localhost:${port}`, {
        auth: {
            token
        }
    });
};
