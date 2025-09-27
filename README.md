# Autamedica Signaling Server

Servidor de señalización WebRTC para videoconsultas médicas usando Cloudflare Durable Objects.

## 🚀 Características

- **WebRTC Signaling**: Intercambio de offers, answers e ICE candidates
- **Cloudflare Durable Objects**: Estado persistente y escalabilidad global
- **Salas de Videollamada**: Múltiples salas simultáneas
- **Tipos de Usuario**: Soporte para doctores y pacientes
- **Heartbeat**: Monitoreo de conexiones activas
- **CORS**: Habilitado para todas las apps Autamedica

## 🏗️ Arquitectura

```
Doctor/Patient App → WebSocket → Durable Object → WebSocket → Doctor/Patient App
```

### Flujo de Videollamada:
1. **Crear sala**: App solicita nueva sala de videollamada
2. **Conectar usuarios**: Doctor y paciente se conectan via WebSocket
3. **Intercambio WebRTC**: Servidor reenvía offers, answers, ICE candidates
4. **Conexión P2P**: Se establece conexión directa entre usuarios
5. **Monitoreo**: Heartbeat mantiene conexiones activas

## 📡 API Endpoints

### WebSocket Connection
```
GET /connect?roomId=xxx&userId=xxx&userType=doctor|patient
```

### Health Check
```
GET /health
```

## 🔧 Desarrollo Local

```bash
# Instalar dependencias
npm install

# Desarrollo local
npm run dev

# Deploy a Cloudflare
npm run deploy

# Ver logs en tiempo real
npm run tail
```

## 🌐 Deployment

### Configuración en Cloudflare:
- **Workers**: Lógica de signaling
- **Durable Objects**: Estado de salas persistente
- **WebSockets**: Comunicación en tiempo real

### Variables de Entorno:
```bash
NODE_ENV=production
```

## 🔄 Mensajes WebSocket

### Cliente → Servidor:
```typescript
// Unirse a sala
{
  type: 'join',
  from: 'userId',
  data: { roomId: 'room123' }
}

// Offer WebRTC
{
  type: 'offer',
  from: 'doctor1',
  to: 'patient1',
  data: { sdp: '...', type: 'offer' }
}

// Answer WebRTC
{
  type: 'answer',
  from: 'patient1',
  to: 'doctor1',
  data: { sdp: '...', type: 'answer' }
}

// ICE Candidate
{
  type: 'ice-candidate',
  from: 'doctor1',
  to: 'patient1',
  data: { candidate: '...', sdpMLineIndex: 0 }
}

// Heartbeat
{
  type: 'ping',
  from: 'userId'
}
```

### Servidor → Cliente:
```typescript
// Usuario se unió
{
  type: 'user-joined',
  from: 'server',
  data: { userId: 'doctor1', userType: 'doctor' }
}

// Usuario se desconectó
{
  type: 'user-left',
  from: 'server',
  data: { userId: 'patient1', userType: 'patient' }
}

// Respuesta heartbeat
{
  type: 'pong',
  from: 'server'
}
```

## 🔐 Seguridad

- **CORS**: Configurado para dominios Autamedica
- **Rate Limiting**: Implementado via Cloudflare
- **WebSocket Auth**: Validación de usuarios via query params
- **Room Isolation**: Cada sala es una instancia independiente

## 📊 Monitoreo

- **Health Endpoint**: `/health` para checks de disponibilidad
- **Cloudflare Analytics**: Métricas de uso y rendimiento
- **Logs**: Wrangler tail para debugging en tiempo real

## 🔗 Integración

### En aplicaciones cliente:
```typescript
const ws = new WebSocket('wss://signaling.autamedica.com/connect?roomId=room123&userId=doctor1&userType=doctor');

ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  // Manejar mensajes de signaling
};

// Enviar offer
ws.send(JSON.stringify({
  type: 'offer',
  to: 'patient1',
  data: rtcOffer
}));
```

## 🚀 URLs de Deployment

- **Producción**: https://signaling.autamedica.com
- **Staging**: https://autamedica-signaling-server.workers.dev