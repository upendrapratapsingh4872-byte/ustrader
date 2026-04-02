const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.static('public'));

const rooms = new Map();
const callerIds = new Map(); // Store temporary caller IDs

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Handle custom caller ID
  socket.on('set-caller-id', (callerId) => {
    callerIds.set(socket.id, callerId);
    console.log(`User ${socket.id} set caller ID: ${callerId}`);
  });

  // Create or join room
  socket.on('create-room', (roomId) => {
    socket.join(roomId);
    rooms.set(roomId, { creator: socket.id });
    socket.emit('room-created', roomId);
  });

  socket.on('join-room', (roomId) => {
    const room = rooms.get(roomId);
    if (room && room.creator !== socket.id) {
      socket.join(roomId);
      socket.to(roomId).emit('incoming-call', {
        from: socket.id,
        callerId: callerIds.get(socket.id) || 'Anonymous',
        roomId
      });
      socket.emit('room-joined', roomId);
    } else {
      socket.emit('room-error', 'Room not found or already in room');
    }
  });

  // WebRTC signaling
  socket.on('offer', (data) => {
    socket.to(data.roomId).emit('offer', {
      offer: data.offer,
      from: socket.id,
      callerId: callerIds.get(socket.id) || 'Anonymous'
    });
  });

  socket.on('answer', (data) => {
    socket.to(data.roomId).emit('answer', {
      answer: data.answer,
      from: socket.id
    });
  });

  socket.on('ice-candidate', (data) => {
    socket.to(data.roomId).emit('ice-candidate', {
      candidate: data.candidate,
      from: socket.id
    });
  });

  socket.on('disconnect', () => {
    callerIds.delete(socket.id);
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});