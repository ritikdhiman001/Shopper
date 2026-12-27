import { useGLTF } from "@react-three/drei";

/**
 * Points the glTF loader at the Draco decoder that ships with the project.
 *
 * A `.glb` compressed with Draco needs the decoder to be fetched before the
 * model can be shown. The loader would otherwise reach for a decoder on a
 * public CDN, which means a shopper's browser depends on a third-party host
 * being reachable and correct. The decoder is served from this app instead,
 * so the viewer works on a locked-down network and behind a strict
 * content-security policy.
 */
const DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;

useGLTF.setDecoderPath(DECODER_PATH);

export default DECODER_PATH;
