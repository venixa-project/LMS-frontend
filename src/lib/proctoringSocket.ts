/**
 * Real-Time Proctoring Socket & WebRTC Media Forwarding Hub
 * 
 * Capabilities:
 * - Native zero-dependency WebSocket transport for Socket.IO v4 protocol
 * - Automatic reconnection with exponential backoff
 * - Real-time proctoring event distribution:
 *   STUDENT_EXAM_JOINED, STUDENT_VIDEO_STREAM_READY, STUDENT_VIDEO_DISCONNECTED,
 *   STUDENT_VIDEO_RECONNECTED, PROCTORING_WARNING, MANUAL_WARNING,
 *   WARNING_ACKNOWLEDGED, ADMIN_FORCE_STOP, EXAM_TERMINATED
 * - WebRTC PeerConnection management for real-time live webcam video streaming (30 FPS)
 *   from Candidate to Admin Live Proctoring Wall
 */

export interface SocketEventCallback {
  (data: any): void;
}

export interface CandidateStreamMessage {
  studentId: string;
  assessmentId: string;
  sessionId?: string;
  status: 'connected' | 'reconnecting' | 'disconnected' | 'terminated';
  cameraActive: boolean;
  micActive: boolean;
  audioLevel?: number;
  faceStatus?: string;
  latestSnapshot?: string;
  timestamp: string;
}

export class ProctoringSocketClient {
  private ws: WebSocket | null = null;
  private url: string = '';
  private token: string = '';
  private isConnected: boolean = false;
  private isNamespaceReady: boolean = false;
  private listeners: Map<string, Set<SocketEventCallback>> = new Map();
  private reconnectTimer: any = null;
  private heartbeatInterval: any = null;
  private activeAssessmentId: string | null = null;
  private activeRole: 'student' | 'admin' = 'student';
  private localStream: MediaStream | null = null;
  private peerConnections: Map<string, RTCPeerConnection> = new Map();
  private peerOfferTimestamps: Map<string, number> = new Map();
  private remoteStreams: Map<string, MediaStream> = new Map();
  private iceServersLoaded: boolean = false;
  private iceServersLoadPromise: Promise<void> | null = null;
  private iceCandidateQueues: Map<string, RTCIceCandidateInit[]> = new Map();
  private onRemoteStreamCallbacks: Set<(studentId: string, stream: MediaStream) => void> = new Set();
  private studentDetails: { studentId: string; studentName: string; rollNo?: string; sessionId?: string } | null = null;
  private isManuallyClosed: boolean = false;
  private pendingEmitQueue: string[] = [];

  constructor() {
    // Robust STUN servers for WebRTC NAT traversal across LAN and WAN
    const defaultStunServers: RTCIceServer[] = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
    ];

    // Optional TURN credentials from environment variables for WAN & cross-NAT reliability
    const envTurnUrl = (import.meta as any).env?.VITE_TURN_URL;
    const envTurnUsername = (import.meta as any).env?.VITE_TURN_USERNAME;
    const envTurnCredential = (import.meta as any).env?.VITE_TURN_CREDENTIAL;

    if (envTurnUrl) {
      const turnUrls = envTurnUrl.split(',').map((u: string) => u.trim()).filter(Boolean);
      const turnConfig: RTCIceServer = {
        urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
        ...(envTurnUsername ? { username: envTurnUsername } : {}),
        ...(envTurnCredential ? { credential: envTurnCredential } : {}),
      };
      this.iceServers = [...defaultStunServers, turnConfig];
    } else {
      this.iceServers = defaultStunServers;
    }
  }

  private iceServers: RTCIceServer[];

  /**
   * Resolves the production or development Socket.IO WebSocket URL.
   * Uses VITE_SOCKET_URL / VITE_API_BASE_URL in deployed builds (e.g. Vercel -> Railway),
   * falling back to current window.location.host only when running against local Vite proxy.
   */
  public buildSocketUrl(
    token: string,
    role: 'student' | 'admin' = 'student',
    envOverride?: { VITE_SOCKET_URL?: string; VITE_API_BASE_URL?: string; VITE_API_URL?: string }
  ): string {
    const env = envOverride || (import.meta as any)?.env || {};
    const rawConfigured = (env.VITE_SOCKET_URL || env.VITE_API_BASE_URL || env.VITE_API_URL || '').trim();
    const isBrowserLocal =
      typeof window !== 'undefined' &&
      ['localhost', '127.0.0.1'].includes(window.location.hostname);

    let wsOrigin = '';
    if (rawConfigured && (isBrowserLocal || (!rawConfigured.includes('localhost') && !rawConfigured.includes('127.0.0.1')))) {
      if (rawConfigured.startsWith('http://') || rawConfigured.startsWith('https://') || rawConfigured.startsWith('ws://') || rawConfigured.startsWith('wss://')) {
        try {
          const parsed = new URL(rawConfigured);
          const wsProto = parsed.protocol === 'https:' || parsed.protocol === 'wss:' ? 'wss:' : 'ws:';
          wsOrigin = `${wsProto}//${parsed.host}`;
        } catch {}
      }
    }

    if (!wsOrigin) {
      const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:';
      const wsProtocol = isSecure ? 'wss:' : 'ws:';
      const host = typeof window !== 'undefined' ? window.location.host : 'localhost:5173';
      wsOrigin = `${wsProtocol}//${host}`;
    }

    return `${wsOrigin}/socket.io/?EIO=4&transport=websocket&token=${encodeURIComponent(token || 'guest')}&role=${encodeURIComponent(role)}`;
  }

  public setStudentDetails(details: { studentId: string; studentName: string; rollNo?: string; sessionId?: string }): void {
    this.studentDetails = details;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.activeAssessmentId) {
      this.emit('join_exam_proctoring', {
        assessmentId: this.activeAssessmentId,
        role: this.activeRole,
        ...this.studentDetails,
      });
    }
  }

  public connect(
    token: string,
    assessmentId?: string,
    role: 'student' | 'admin' = 'student',
    studentDetails?: { studentId: string; studentName: string; rollNo?: string; sessionId?: string }
  ): void {
    this.isManuallyClosed = false;
    this.token = token;
    if (assessmentId) this.activeAssessmentId = assessmentId;
    this.activeRole = role;
    if (studentDetails) {
      this.studentDetails = studentDetails;
    }

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (assessmentId) {
        this.emit('join_exam_proctoring', {
          assessmentId,
          role,
          ...this.studentDetails,
        });
      }
      return;
    }

    try {
      this.url = this.buildSocketUrl(token, role);

      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        // Transport is open, wait for Server '0' -> Client '40{token}' -> Server '40' namespace ACK
        // before flushing pendingEmitQueue or emitting join_exam_proctoring.
        this.isNamespaceReady = false;
      };

      this.ws.onmessage = (event) => {
        this.handleRawMessage(event.data);
      };

      this.ws.onclose = () => {
        this.cleanupConnection();
        this.trigger('disconnected', {});
        if (!this.isManuallyClosed) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (err) => {
        console.warn('[ProctoringSocket] WebSocket transport notice:', err);
      };
    } catch (e) {
      console.warn('[ProctoringSocket] Connection init error:', e);
      if (!this.isManuallyClosed) {
        this.scheduleReconnect();
      }
    }
  }

  private startHeartbeat(): void {
    // Engine.IO v4 is server-initiated ping ('2' -> client replies '3' in handleRawMessage).
    // Sending client-initiated '2' causes Engine.IO v4 servers to close the socket.
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  private cleanupConnection(): void {
    this.isConnected = false;
    this.isNamespaceReady = false;
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isConnected && this.token) {
        this.connect(this.token, this.activeAssessmentId || undefined, this.activeRole);
      }
    }, 3000);
  }

  private handleRawMessage(data: any): void {
    if (typeof data !== 'string') return;

    // Socket.IO Engine.IO protocol packets:
    // "0" = Handshake/Open packet
    // "2" = Ping (client responds with "3" Pong)
    // "3" = Pong
    // "40" = Socket.IO connected
    // "42[eventName, payload]" = Socket.IO custom event
    if (data === '2') {
      this.ws?.send('3'); // pong
      return;
    }

    if (data.startsWith('0')) {
      // Send Engine.IO v4 Socket.IO namespace connect packet with properly serialized auth
      this.ws?.send(`40${JSON.stringify({ token: this.token })}`);
      return;
    }

    if (data.startsWith('40')) {
      // Socket.IO namespace '/' connected! Now safe to emit room joins & flush queued packets
      this.isConnected = true;
      this.isNamespaceReady = true;
      this.startHeartbeat();
      this.trigger('connected', { role: this.activeRole });

      while (this.pendingEmitQueue.length > 0) {
        const queued = this.pendingEmitQueue.shift();
        if (queued && this.ws && this.ws.readyState === WebSocket.OPEN) {
          try { this.ws.send(queued); } catch {}
        }
      }

      if (this.activeAssessmentId) {
        this.emit('join_exam_proctoring', {
          assessmentId: this.activeAssessmentId,
          role: this.activeRole,
          ...this.studentDetails,
        });

        if (this.activeRole === 'admin') {
          this.emit('ADMIN_REQUEST_STREAM', { assessmentId: this.activeAssessmentId });
        } else if (this.localStream && this.studentDetails) {
          this.emit('STUDENT_VIDEO_STREAM_READY', {
            studentId: this.studentDetails.studentId,
            studentName: this.studentDetails.studentName,
            rollNo: this.studentDetails.rollNo,
            assessmentId: this.activeAssessmentId,
            sessionId: this.studentDetails.sessionId,
            cameraActive: true,
            timestamp: new Date().toISOString(),
          });
          this.initiatePeerOfferToAdmin(this.activeAssessmentId, this.studentDetails.studentId);
        }
      }
      return;
    }

    if (data.startsWith('42')) {
      try {
        const jsonStr = data.slice(2);
        const parsed = JSON.parse(jsonStr);
        if (Array.isArray(parsed) && parsed.length >= 2) {
          const [eventName, payload] = parsed;
          this.handleSocketEvent(eventName, payload);
        }
      } catch (err) {
        console.warn('[ProctoringSocket] Parse error on packet:', data);
      }
    }
  }

  private handleSocketEvent(eventName: string, payload: any): void {
    // 1. WebRTC Signaling Dispatch
    if (eventName === 'webrtc_signal') {
      this.handleIncomingWebRTCSignal(payload);
    }

    if (eventName === 'ADMIN_REQUEST_STREAM' || eventName === 'renegotiate_candidate_stream') {
      if (this.localStream && this.studentDetails && this.activeAssessmentId) {
        this.initiatePeerOfferToAdmin(this.activeAssessmentId, this.studentDetails.studentId, payload?.adminSocketId);
      }
    }

    // 2. Dispatch to registered listeners
    this.trigger(eventName, payload);
  }

  public isSocketConnected(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN && this.isConnected && this.isNamespaceReady);
  }

  public getBufferedAmount(): number {
    return this.ws ? this.ws.bufferedAmount : 0;
  }

  public requestCandidateStreams(assessmentId: string): void {
    this.emit('ADMIN_REQUEST_STREAM', { assessmentId });
  }

  public emit(eventName: string, payload: any): void {
    const packet = `42${JSON.stringify([eventName, payload])}`;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isNamespaceReady) {
      this.ws.send(packet);
    } else if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || (this.ws.readyState === WebSocket.OPEN && !this.isNamespaceReady))) {
      if (this.pendingEmitQueue.length < 200) {
        this.pendingEmitQueue.push(packet);
      }
    } else {
      // Local event fallback
      this.trigger(eventName, payload);
    }
  }

  public on(eventName: string, callback: SocketEventCallback): () => void {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName)!.add(callback);
    return () => {
      this.listeners.get(eventName)?.delete(callback);
    };
  }

  private trigger(eventName: string, data: any): void {
    const handlers = this.listeners.get(eventName);
    if (handlers) {
      handlers.forEach((fn) => {
        try {
          fn(data);
        } catch (e) {
          console.warn(`[ProctoringSocket] Error in listener for ${eventName}:`, e);
        }
      });
    }
  }

  // -------------------------------------------------------------
  // WebRTC LIVE VIDEO STREAMING ENGINE (Candidate -> Admin Video Wall)
  // -------------------------------------------------------------

  /**
   * Called by StudentProctorWidget to register local webcam stream
   */
  public registerLocalMediaStream(
    stream: MediaStream,
    details: { studentId: string; studentName: string; rollNo?: string; assessmentId: string; sessionId?: string }
  ): void {
    this.localStream = stream;
    this.studentDetails = details;
    this.activeAssessmentId = details.assessmentId;

    // Notify backend that stream is ready
    this.emit('STUDENT_VIDEO_STREAM_READY', {
      studentId: details.studentId,
      studentName: details.studentName,
      rollNo: details.rollNo,
      assessmentId: details.assessmentId,
      sessionId: details.sessionId,
      cameraActive: true,
      timestamp: new Date().toISOString(),
    });

    // Also send an initial WebRTC offer to the admin room
    this.initiatePeerOfferToAdmin(details.assessmentId, details.studentId);
  }

  private async ensureIceServersLoaded(): Promise<void> {
    if (this.iceServersLoaded) return;
    if (this.iceServersLoadPromise) return this.iceServersLoadPromise;
    if (typeof fetch !== 'undefined' && typeof window !== 'undefined') {
      this.iceServersLoadPromise = (async () => {
        try {
          const env = (import.meta as any)?.env || {};
          const rawApi = (env.VITE_API_BASE_URL || env.VITE_API_URL || '/api/v1').replace(/\/$/, '');
          const res = await fetch(`${rawApi}/proctoring/ice-servers`, {
            headers: this.token ? { Authorization: `Bearer ${this.token}` } : {},
          });
          if (res.ok) {
            const json: any = await res.json();
            const servers = json?.data?.iceServers || json?.iceServers;
            if (Array.isArray(servers) && servers.length > 0) {
              this.iceServers = servers;
            }
          }
        } catch {
        } finally {
          this.iceServersLoaded = true;
        }
      })();
      return this.iceServersLoadPromise;
    }
    this.iceServersLoaded = true;
  }

  /**
   * Candidate creates WebRTC Offer and sends it to a specific admin socket (or admin room)
   */
  public async initiatePeerOfferToAdmin(assessmentId: string, studentId: string, adminSocketId?: string): Promise<void> {
    if (!this.localStream) return;

    try {
      await this.ensureIceServersLoaded();
      const pcKey = adminSocketId ? `admin-${adminSocketId}` : `admin-wall-${assessmentId}`;
      const candQueueKey = `candidate-side-${adminSocketId || 'wall'}`;
      let pc = this.peerConnections.get(pcKey);
      const lastOfferAt = this.peerOfferTimestamps.get(pcKey) || 0;
      if (
        pc &&
        (pc.connectionState === 'connected' ||
          ((pc.connectionState === 'connecting' || pc.signalingState === 'have-local-offer') && Date.now() - lastOfferAt < 6000))
      ) {
        // Already connected or actively negotiating with this exact admin peer
        return;
      }
      if (pc && pc.connectionState !== 'closed' && pc.connectionState !== 'failed') {
        try { pc.close(); } catch {}
      }

      this.peerOfferTimestamps.set(pcKey, Date.now());
      pc = new RTCPeerConnection({ iceServers: this.iceServers });
      this.peerConnections.set(pcKey, pc);
      if (!adminSocketId) {
        this.peerConnections.set(studentId, pc);
      }
      this.iceCandidateQueues.set(candQueueKey, []);

      this.localStream.getTracks().forEach((track) => {
        pc!.addTrack(track, this.localStream!);
      });

      // Adaptive video quality & framerate stabilization (maintain 30 FPS at 500 kbps cap for multi-view efficiency)
      try {
        pc.getSenders().forEach((sender) => {
          if (sender.track?.kind === 'video') {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) {
              params.encodings = [{}];
            }
            params.encodings[0].maxBitrate = 500000; // 500 kbps cap for smooth multi-stream rendering
            (params.encodings[0] as any).minBitrate = 150000;
            params.encodings[0].maxFramerate = 30; // 30 FPS target
            (params as any).degradationPreference = 'maintain-framerate';
            sender.setParameters(params).catch(() => {});
          }
        });
      } catch (e) {}

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          this.emit('webrtc_signal', {
            ...(adminSocketId ? { to: adminSocketId } : {}),
            assessmentId,
            studentId,
            signal: { candidate: event.candidate },
            type: 'candidate',
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc?.connectionState === 'failed' || pc?.connectionState === 'disconnected') {
          console.warn('[WebRTC] Candidate connection state:', pc.connectionState, '- auto renegotiating');
          if (typeof (pc as any).restartIce === 'function') {
            (pc as any).restartIce();
          }
          setTimeout(() => {
            if (this.localStream && this.studentDetails && this.activeAssessmentId) {
              this.initiatePeerOfferToAdmin(this.activeAssessmentId, this.studentDetails.studentId, adminSocketId);
            }
          }, 2000);
        }
      };

      const offer = await pc.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false,
      });
      await pc.setLocalDescription(offer);

      this.emit('webrtc_signal', {
        ...(adminSocketId ? { to: adminSocketId } : {}),
        assessmentId,
        studentId,
        signal: { sdp: pc.localDescription },
        type: 'offer',
      });
    } catch (err) {
      console.warn('[ProctoringSocket] WebRTC offer creation notice:', err);
    }
  }

  /**
   * Handle incoming WebRTC signals (Offers, Answers, ICE Candidates)
   */
  private async handleIncomingWebRTCSignal(payload: {
    from?: string;
    fromUser?: string;
    studentId?: string;
    assessmentId?: string;
    signal: any;
    type?: 'offer' | 'answer' | 'candidate';
  }): Promise<void> {
    const { from, studentId, signal, type, assessmentId } = payload;
    const targetKey = studentId || from || 'default';

    // 1. If Admin receives an OFFER from a candidate:
    if (this.activeRole === 'admin' && signal?.sdp?.type === 'offer') {
      try {
        await this.ensureIceServersLoaded();
        let pc = this.peerConnections.get(targetKey);
        if (!pc || pc.connectionState === 'closed' || pc.connectionState === 'failed' || pc.signalingState !== 'stable') {
          if (pc) {
            try { pc.close(); } catch {}
          }
          pc = new RTCPeerConnection({ iceServers: this.iceServers });
          this.peerConnections.set(targetKey, pc);
          if (from) this.peerConnections.set(from, pc);
          if (studentId) this.peerConnections.set(studentId, pc);
          this.iceCandidateQueues.set(targetKey, []);

          pc.ontrack = (event) => {
            let remote: MediaStream | null = null;
            if (event.streams && event.streams[0]) {
              remote = event.streams[0];
            } else if (event.track) {
              remote = new MediaStream([event.track]);
            }
            if (remote) {
              this.remoteStreams.set(targetKey, remote);
              if (studentId) this.remoteStreams.set(studentId, remote);
              this.onRemoteStreamCallbacks.forEach((cb) => {
                cb(targetKey, remote!);
                if (studentId && studentId !== targetKey) cb(studentId, remote!);
              });
            }
          };

          pc.onicecandidate = (event) => {
            if (event.candidate && from) {
              this.emit('webrtc_signal', {
                to: from,
                studentId: targetKey,
                assessmentId,
                signal: { candidate: event.candidate },
                type: 'candidate',
              });
            }
          };

          pc.onconnectionstatechange = () => {
            if (pc?.connectionState === 'failed' || pc?.connectionState === 'disconnected') {
              console.warn(`[WebRTC Admin] Candidate ${targetKey} connection state:`, pc.connectionState);
            }
          };
        }

        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));

        // Drain queued candidates for this targetKey
        const queued = this.iceCandidateQueues.get(targetKey) || [];
        while (queued.length > 0) {
          const cand = queued.shift();
          if (cand) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch (err) {}
          }
        }

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        this.emit('webrtc_signal', {
          to: from,
          studentId: targetKey,
          assessmentId,
          signal: { sdp: pc.localDescription },
          type: 'answer',
        });
      } catch (e) {
        console.warn('[ProctoringSocket] Error answering candidate WebRTC offer:', e);
      }
      return;
    }

    // 2. If Candidate receives an ANSWER from Admin:
    if (this.activeRole === 'student' && signal?.sdp?.type === 'answer') {
      const pcKey = from ? `admin-${from}` : `admin-wall-${assessmentId || this.activeAssessmentId}`;
      const candQueueKey = `candidate-side-${from || 'wall'}`;
      const pc =
        this.peerConnections.get(pcKey) ||
        this.peerConnections.get(`admin-wall-${assessmentId || this.activeAssessmentId}`) ||
        Array.from(this.peerConnections.values())[0];
      if (pc && pc.signalingState !== 'stable') {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));

          // Drain queued candidates on candidate side
          const queued = this.iceCandidateQueues.get(candQueueKey) || this.iceCandidateQueues.get('candidate-side') || [];
          while (queued.length > 0) {
            const cand = queued.shift();
            if (cand) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch (err) {}
            }
          }
        } catch (e) {
          console.warn('[ProctoringSocket] Error setting remote answer on candidate:', e);
        }
      }
      return;
    }

    // 3. ICE Candidate exchange:
    if (signal?.candidate) {
      const candKey =
        this.activeRole === 'admin'
          ? targetKey
          : from && this.peerConnections.has(`admin-${from}`)
          ? `admin-${from}`
          : `admin-wall-${assessmentId || this.activeAssessmentId}`;
      const pc =
        this.peerConnections.get(candKey) ||
        this.peerConnections.get(targetKey) ||
        Array.from(this.peerConnections.values())[0];

      if (pc && pc.remoteDescription && pc.remoteDescription.type) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } catch (e) {}
      } else {
        const queueKey = this.activeRole === 'admin' ? targetKey : `candidate-side-${from || 'wall'}`;
        if (!this.iceCandidateQueues.has(queueKey)) {
          this.iceCandidateQueues.set(queueKey, []);
        }
        this.iceCandidateQueues.get(queueKey)!.push(signal.candidate);
      }
    }
  }

  /**
   * Candidate acknowledges a proctoring warning
   */
  public acknowledgeWarning(data: {
    studentId: string;
    assessmentId: string;
    sessionId?: string;
    warningCount: number;
    timestamp: string;
  }): void {
    this.emit('WARNING_ACKNOWLEDGED', data);
  }

  /**
   * Subscribe to incoming live WebRTC video streams for candidates
   */
  public onRemoteStream(callback: (studentId: string, stream: MediaStream) => void): () => void {
    this.onRemoteStreamCallbacks.add(callback);
    // Replay any already connected remote streams
    this.remoteStreams.forEach((stream, studentId) => {
      callback(studentId, stream);
    });
    return () => {
      this.onRemoteStreamCallbacks.delete(callback);
    };
  }

  public getRemoteStream(studentId: string): MediaStream | null {
    return this.remoteStreams.get(studentId) || null;
  }

  public getIceConnectionState(targetKey: string): RTCIceConnectionState | null {
    const pc = this.peerConnections.get(targetKey) ||
      this.peerConnections.get(targetKey.toLowerCase()) ||
      this.peerConnections.get(`admin-wall-${this.activeAssessmentId}`);
    return pc ? pc.iceConnectionState : null;
  }

  public getPeerConnection(targetKey: string): RTCPeerConnection | null {
    return this.peerConnections.get(targetKey) ||
      this.peerConnections.get(targetKey.toLowerCase()) ||
      this.peerConnections.get(`admin-wall-${this.activeAssessmentId}`) || null;
  }

  public closeAllPeers(): void {
    this.peerConnections.forEach((pc) => {
      try { pc.close(); } catch {}
    });
    this.peerConnections.clear();
    this.remoteStreams.clear();
    this.iceCandidateQueues.clear();
  }

  public disconnect(): void {
    this.isManuallyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupConnection();
    this.closeAllPeers();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.studentDetails = null;
    this.activeAssessmentId = null;
  }
}

export function getShortNumericId(seed?: string | number | null): string {
  if (!seed) return String(Math.floor(100 + Math.random() * 900));
  const str = String(seed).trim();
  // If already 2-4 digits, return directly
  const numMatch = str.match(/\b\d{2,4}\b/);
  if (numMatch) return numMatch[0];
  // Generate stable numerical ID between 100 and 9999 (2 to 4 digits)
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  const numericVal = 100 + (hash % 9900);
  return String(numericVal);
}

export const proctoringSocket = new ProctoringSocketClient();
