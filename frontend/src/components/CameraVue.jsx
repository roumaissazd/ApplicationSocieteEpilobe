import './CameraVue.css'

// Aperçu de la caméra (effet miroir) avec un ovale de cadrage : le visage doit le remplir.
function CameraVue({ videoRef }) {
  return (
    <div className="camera-vue">
      <video ref={videoRef} autoPlay playsInline muted />
      <div className="camera-vue-guide" aria-hidden="true" />
    </div>
  )
}

export default CameraVue
