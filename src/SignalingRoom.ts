interface WebSocketConnection {
  webSocket: WebSocket;
  userId: string;
  userType: 'doctor' | 'patient';
  isAlive: boolean;
}

interface SignalingMessage {
  type: 'offer' | 'answer' | 'ice-candidate' | 'join' | 'leave' | 'user-joined' | 'user-left' | 'ping' | 'pong';
  from: string;
  to?: string;
  data?: any;
  userType?: 'doctor' | 'patient';
}

export class SignalingRoom {
  private connections: Map<string, WebSocketConnection> = new Map();
  private roomId: string = '';

  constructor(private state: DurableObjectState, private env: any) {}

  async fetch(request: Request): Promise<Response> {
    const webSocketPair = Object.values(new WebSocketPair());
    const [client, server] = webSocketPair;

    // Get user info from request
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId') || 'anonymous';
    const userType = (url.searchParams.get('userType') as 'doctor' | 'patient') || 'patient';

    // Accept WebSocket connection
    server.accept();

    // Store connection
    const connection: WebSocketConnection = {
      webSocket: server,
      userId,
      userType,
      isAlive: true
    };

    this.connections.set(userId, connection);

    // Send current room participants to new user
    const participants = Array.from(this.connections.entries()).map(([id, conn]) => ({
      userId: id,
      userType: conn.userType
    }));

    this.sendToUser(userId, {
      type: 'join',
      from: 'server',
      data: { participants, roomId: this.roomId }
    });

    // Notify others about new user
    this.broadcastToOthers(userId, {
      type: 'user-joined',
      from: 'server',
      data: { userId, userType }
    });

    // Handle WebSocket messages
    server.addEventListener('message', async (event) => {
      try {
        const message: SignalingMessage = JSON.parse(event.data as string);
        await this.handleMessage(userId, message);
      } catch (error) {
        console.error('Error handling message:', error);
        this.sendToUser(userId, {
          type: 'error',
          from: 'server',
          data: { error: 'Invalid message format' }
        });
      }
    });

    // Handle WebSocket close
    server.addEventListener('close', () => {
      this.handleDisconnection(userId);
    });

    // Handle WebSocket error
    server.addEventListener('error', (error) => {
      console.error('WebSocket error for user', userId, ':', error);
      this.handleDisconnection(userId);
    });

    // Setup heartbeat
    this.setupHeartbeat(userId);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  private async handleMessage(from: string, message: SignalingMessage): Promise<void> {
    switch (message.type) {
      case 'offer':
      case 'answer':
      case 'ice-candidate':
        // Forward signaling messages to specific user
        if (message.to) {
          this.sendToUser(message.to, {
            ...message,
            from
          });
        }
        break;

      case 'ping':
        // Respond to ping with pong
        this.sendToUser(from, {
          type: 'pong',
          from: 'server'
        });
        break;

      case 'pong':
        // Update connection alive status
        const connection = this.connections.get(from);
        if (connection) {
          connection.isAlive = true;
        }
        break;

      default:
        console.warn('Unknown message type:', message.type);
    }
  }

  private handleDisconnection(userId: string): void {
    const connection = this.connections.get(userId);
    if (connection) {
      this.connections.delete(userId);

      // Notify others about user leaving
      this.broadcastToOthers(userId, {
        type: 'user-left',
        from: 'server',
        data: { userId, userType: connection.userType }
      });

      console.log('User disconnected:', userId);
    }
  }

  private sendToUser(userId: string, message: SignalingMessage): void {
    const connection = this.connections.get(userId);
    if (connection && connection.webSocket.readyState === WebSocket.READY_STATE_OPEN) {
      try {
        connection.webSocket.send(JSON.stringify(message));
      } catch (error) {
        console.error('Error sending message to user', userId, ':', error);
        this.handleDisconnection(userId);
      }
    }
  }

  private broadcastToOthers(excludeUserId: string, message: SignalingMessage): void {
    for (const [userId, connection] of this.connections.entries()) {
      if (userId !== excludeUserId && connection.webSocket.readyState === WebSocket.READY_STATE_OPEN) {
        try {
          connection.webSocket.send(JSON.stringify(message));
        } catch (error) {
          console.error('Error broadcasting to user', userId, ':', error);
          this.handleDisconnection(userId);
        }
      }
    }
  }

  private setupHeartbeat(userId: string): void {
    // Send ping every 30 seconds
    const heartbeatInterval = setInterval(() => {
      const connection = this.connections.get(userId);
      if (!connection || connection.webSocket.readyState !== WebSocket.READY_STATE_OPEN) {
        clearInterval(heartbeatInterval);
        return;
      }

      if (!connection.isAlive) {
        // Connection is dead, clean up
        clearInterval(heartbeatInterval);
        this.handleDisconnection(userId);
        return;
      }

      // Mark as potentially dead and send ping
      connection.isAlive = false;
      this.sendToUser(userId, {
        type: 'ping',
        from: 'server'
      });
    }, 30000);
  }

  // Cleanup dead connections periodically
  private async cleanupDeadConnections(): Promise<void> {
    const deadConnections: string[] = [];

    for (const [userId, connection] of this.connections.entries()) {
      if (connection.webSocket.readyState === WebSocket.READY_STATE_CLOSED ||
          connection.webSocket.readyState === WebSocket.READY_STATE_CLOSING) {
        deadConnections.push(userId);
      }
    }

    for (const userId of deadConnections) {
      this.handleDisconnection(userId);
    }
  }
}