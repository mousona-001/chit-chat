import { io } from 'socket.io-client';

// Frontend now connects ONLY to the load balancer.
// The client no longer knows which backend server handles requests.
export const connectWS = (token, port = 4000) => {
    return io(`http://localhost:${port}`, {
        auth: {
            token
        },
        // Expected during this phase:
        // random disconnects
        // xhr poll errors
        // websocket upgrade failures
        //
        // This instability is intentional for learning purposes.
        transports: ['polling', 'websocket']
    });
};
