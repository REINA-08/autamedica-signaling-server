import { SignalingRoom } from './SignalingRoom';

export { SignalingRoom };

interface Env {
  SIGNALING_ROOM: DurableObjectNamespace;
}

interface ConnectRequest {
  roomId: string;
  userId: string;
  userType: 'doctor' | 'patient';
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Enable CORS
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === '/health') {
      return new Response(
        JSON.stringify({
          status: 'healthy',
          service: 'autamedica-signaling-server',
          timestamp: new Date().toISOString()
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders
          }
        }
      );
    }

    if (url.pathname === '/connect' && request.method === 'GET') {
      try {
        const roomId = url.searchParams.get('roomId');
        const userId = url.searchParams.get('userId');
        const userType = url.searchParams.get('userType') as 'doctor' | 'patient';

        if (!roomId || !userId || !userType) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameters: roomId, userId, userType' }),
            {
              status: 400,
              headers: {
                'Content-Type': 'application/json',
                ...corsHeaders
              }
            }
          );
        }

        // Get Durable Object instance
        const roomObjectId = env.SIGNALING_ROOM.idFromName(roomId);
        const roomObject = env.SIGNALING_ROOM.get(roomObjectId);

        // Upgrade to WebSocket
        const webSocketPair = new WebSocketPair();
        const [client, server] = Object.values(webSocketPair);

        // Accept the WebSocket connection
        await roomObject.fetch(request, {
          webSocket: server,
          userId,
          userType
        });

        return new Response(null, {
          status: 101,
          webSocket: client,
          headers: corsHeaders
        });
      } catch (error) {
        console.error('Connection error:', error);
        return new Response(
          JSON.stringify({ error: 'Failed to establish connection' }),
          {
            status: 500,
            headers: {
              'Content-Type': 'application/json',
              ...corsHeaders
            }
          }
        );
      }
    }

    return new Response(
      JSON.stringify({
        error: 'Not Found',
        availableEndpoints: [
          'GET /health - Check service health',
          'GET /connect?roomId=xxx&userId=xxx&userType=doctor|patient - Connect to signaling room'
        ]
      }),
      {
        status: 404,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders
        }
      }
    );
  },
};