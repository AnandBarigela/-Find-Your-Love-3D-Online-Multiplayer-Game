const ICE_SERVERS = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

/**
 * Creates a WebRTC voice chat controller using Socket.IO for signaling.
 */
export function createVoiceChat({
  socket,
  remoteAudio,
  getPartnerId,
  onLocalState,
  onPartnerState,
  onStatus,
}) {
  let pc = null;
  let localStream = null;
  let micOn = false;
  let speakerMuted = false;
  let makingOffer = false;
  let ignoreOffer = false;
  let isSettingRemoteAnswerPending = false;

  const notifyLocal = () => onLocalState({ micOn, speakerMuted });

  function ensurePeer() {
    if (pc) return pc;

    pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socket.emit("voice:signal", { candidate });
    };

    pc.onnegotiationneeded = async () => {
      if (!getPartnerId()) return;
      try {
        makingOffer = true;
        await pc.setLocalDescription();
        socket.emit("voice:signal", { description: pc.localDescription });
      } catch (err) {
        onStatus(`Voice connection issue: ${err.message}`);
      } finally {
        makingOffer = false;
      }
    };

    pc.ontrack = ({ streams, track }) => {
      const stream = streams[0] || new MediaStream([track]);
      if (remoteAudio.srcObject !== stream) {
        remoteAudio.srcObject = stream;
        remoteAudio.muted = speakerMuted;
        remoteAudio.play().catch(() => {
          onStatus("Tap the speaker button to hear your partner.");
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc?.connectionState === "connected") {
        onStatus("");
      } else if (pc?.connectionState === "failed") {
        pc.restartIce();
      }
    };

    return pc;
  }

  async function toggleMic() {
    if (!getPartnerId()) {
      onStatus("Match with a partner first to use voice chat.");
      return;
    }

    // Unlock incoming audio playback during user gesture.
    if (remoteAudio.srcObject && !speakerMuted) {
      remoteAudio.play().catch(() => {});
    }

    if (!localStream) {
      if (!navigator.mediaDevices?.getUserMedia) {
        onStatus("Microphone requires HTTPS or localhost.");
        return;
      }
      try {
        onStatus("Requesting microphone…");
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        micOn = true;
        const peer = ensurePeer();
        localStream.getAudioTracks().forEach((track) => {
          peer.addTrack(track, localStream);
        });
        onStatus("");
        socket.emit("voice:state", { micOn: true });
        notifyLocal();
      } catch (err) {
        const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
        onStatus(denied ? "Microphone permission denied." : "No microphone available.");
      }
      return;
    }

    micOn = !micOn;
    localStream.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
    socket.emit("voice:state", { micOn });
    onStatus("");
    notifyLocal();
  }

  function toggleSpeaker() {
    speakerMuted = !speakerMuted;
    remoteAudio.muted = speakerMuted;
    if (!speakerMuted && remoteAudio.srcObject) {
      remoteAudio.play().catch(() => {});
    }
    if (!speakerMuted) onStatus("");
    notifyLocal();
  }

  function cleanup() {
    if (localStream) {
      localStream.getTracks().forEach((t) => t.stop());
      localStream = null;
    }
    if (pc) {
      pc.onicecandidate = null;
      pc.onnegotiationneeded = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      pc = null;
    }
    remoteAudio.srcObject = null;
    micOn = false;
    makingOffer = false;
    ignoreOffer = false;
    isSettingRemoteAnswerPending = false;
    notifyLocal();
    onPartnerState({ micOn: false });
  }

  socket.on("voice:signal", async ({ from, description, candidate }) => {
    const partnerId = getPartnerId();
    if (!partnerId || (from && from !== partnerId)) return;

    const peer = ensurePeer();
    const polite = Boolean(socket.id && partnerId && socket.id > partnerId);

    try {
      if (description) {
        const readyForOffer =
          !makingOffer &&
          (peer.signalingState === "stable" || isSettingRemoteAnswerPending);
        const offerCollision = description.type === "offer" && !readyForOffer;
        ignoreOffer = !polite && offerCollision;
        if (ignoreOffer) return;

        isSettingRemoteAnswerPending = description.type === "answer";
        await peer.setRemoteDescription(description);
        isSettingRemoteAnswerPending = false;

        if (description.type === "offer") {
          await peer.setLocalDescription();
          socket.emit("voice:signal", { description: peer.localDescription });
        }
      } else if (candidate) {
        try {
          await peer.addIceCandidate(candidate);
        } catch (err) {
          if (!ignoreOffer) throw err;
        }
      }
    } catch (err) {
      isSettingRemoteAnswerPending = false;
      onStatus(`Voice setup error: ${err.message}`);
    }
  });

  socket.on("voice:partner-state", ({ micOn: partnerMicOn }) => {
    onPartnerState({ micOn: Boolean(partnerMicOn) });
  });

  socket.on("voice:partner-left", () => {
    cleanup();
    onStatus("Partner disconnected from voice.");
  });

  notifyLocal();

  return { toggleMic, toggleSpeaker, cleanup };
}
