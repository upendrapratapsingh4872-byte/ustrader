class VoIPCaller {
    constructor() {
        this.socket = io();
        this.localStream = null;
        this.remoteStream = null;
        this.peerConnection = null;
        this.currentRoom = null;
        this.customNumber = null;
        
        this.initializeElements();
        this.bindEvents();
        this.socketEvents();
    }

    initializeElements() {
        this.customNumberInput = document.getElementById('customNumber');
        this.setNumberBtn = document.getElementById('setNumberBtn');
        this.currentNumber = document.getElementById('currentNumber');
        this.roomIdInput = document.getElementById('roomId');
        this.createRoomBtn = document.getElementById('createRoom');
        this.joinRoomBtn = document.getElementById('joinRoom');
        this.status = document.getElementById('callStatus');
        this.callInterface = document.getElementById('callInterface');
        this.localVideo = document.getElementById('localVideo');
        this.remoteVideo = document.getElementById('remoteVideo');
        this.muteBtn = document.getElementById('muteBtn');
        this.endCallBtn = document.getElementById('endCallBtn');
    }

    bindEvents() {
        this.setNumberBtn.onclick = () => this.setCustomNumber();
        this.createRoomBtn.onclick = () => this.createRoom();
        this.joinRoomBtn.onclick = () => this.joinRoom();
        this.endCallBtn.onclick = () => this.endCall();
        this.muteBtn.onclick = () => this.toggleMute();
    }

    socketEvents() {
        this.socket.on('room-created', (roomId) => {
            this.status.textContent = `Room created: ${roomId}`;
            this.status.className = 'status';
            this.currentRoom = roomId;
        });

        this.socket.on('room-joined', (roomId) => {
            this.status.textContent = `Joined room: ${roomId}. Waiting for call...`;
            this.currentRoom = roomId;
        });

        this.socket.on('room-error', (message) => {
            this.status.textContent = message;
            this.status.className = 'status';
        });

        this.socket.on('incoming-call', (data) => {
            this.showIncomingCall(data);
        });

        this.socket.on('offer', (data) => {
            this.handleOffer(data);
        });

        this.socket.on('answer', (data) => {
            this.handleAnswer(data);
        });

        this.socket.on('ice-candidate', (data) => {
            this.handleIceCandidate(data);
        });
    }

    async setCustomNumber() {
        const number = this.customNumberInput.value.trim();
        if (number) {
            this.customNumber = number;
            this.currentNumber.textContent = `📞 ${number}`;
            this.socket.emit('set-caller-id', number);
            this.status.textContent = `Caller ID set to: ${number}`;
        }
    }

    createRoom() {
        const roomId = this.generateRoomId();
        this.roomIdInput.value = roomId;
        this.socket.emit('create-room', roomId);
    }

    joinRoom() {
        const roomId = this.roomIdInput.value.trim();
        if (roomId) {
            this.socket.emit('join-room', roomId);
        }
    }

    async showIncomingCall(data) {
        const accept = confirm(`Incoming call from ${data.callerId}\nRoom: ${data.roomId}\nAccept?`);
        if (accept) {
            this.currentRoom = data.roomId;
            await this.startCall();
            this.peerConnection.setRemoteDescription(new RTCSessionDescription(data.offer));
            const answer = await this.peerConnection.createAnswer();
            await this.peerConnection.setLocalDescription(answer);
            this.socket.emit('answer', { answer, roomId: data.roomId });
        }
    }

    async startCall() {
        try {
            this.localStream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: true
            });

            this.localVideo.srcObject = this.localStream;
            this.callInterface.classList.remove('hidden');
            this.status.textContent = 'Call connected!';

            this.peerConnection = new RTCPeerConnection({
                iceServers: [
                    { urls: 'stun:stun.l.google.com:19302' },
                    { urls: 'stun:stun1.l.google.com:19302' }
                ]
            });

            this.localStream.getTracks().forEach(track => {
                this.peerConnection.addTrack(track, this.localStream);
            });

            this.peerConnection.ontrack = (event) => {
                this.remoteVideo.srcObject = event.streams[0];
            };

            this.peerConnection.onicecandidate = (event) => {
                if (event.candidate) {
                    this.socket.emit('ice-candidate', {
                        candidate: event.candidate,
                        roomId: this.currentRoom
                    });
                }
            };

        } catch (error) {
            console.error('Error starting call:', error);
            this.status.textContent = 'Error accessing camera/microphone';
        }
    }

    async handleOffer(data) {
        await this.startCall();
        await this.peerConnection.setRemoteDescription(new RTCSessionDescription(data.offer));
        const answer = await this.peerConnection.createAnswer();
        await this.peerConnection.setLocalDescription(answer);
        this.socket.emit('answer', { answer, roomId: this.currentRoom });
    }

    handleAnswer(data) {
        this.peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
    }

    handleIceCandidate(data) {
        this.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
    }

    toggleMute() {
        const audioTrack = this.localStream.getAudioTracks()[0];
        if (audioTrack) {
            audioTrack.enabled = !audioTrack.enabled;
            this.muteBtn.textContent = audioTrack.enabled ? '🔇 Mute' : '🔊 Unmute';
        }
    }

    endCall() {
        if (this.peerConnection) {
            this.peerConnection.close();
        }
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => track.stop());
        }
        this.callInterface.classList.add('hidden');
        this.localVideo.srcObject = null;
        this.remoteVideo.srcObject = null;
        this.status.textContent = 'Call ended';
        this.peerConnection = null;
        this.localStream = null;
        this.currentRoom = null;
    }

    generateRoomId() {
        return Math.random().toString(36).substring(2, 8).toUpperCase();
    }
}

// Initialize the app when page loads
document.addEventListener('DOMContentLoaded', () => {
    new VoIPCaller();
});