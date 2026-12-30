
import { HocuspocusProvider } from "@hocuspocus/provider";

const COLLABORATION_URL = "ws://localhost:1234";

export function createCollaborationProvider(documentName: string) {
    const provider = new HocuspocusProvider({
        url: COLLABORATION_URL,
        name: documentName, 
    });



    provider.on("connect", () => {
        console.log(`Connected to collaboration document: ${documentName}`);
    });

    provider.on("disconnect", () => {
        console.log(`Disconnected from collaboration document: ${documentName}`);
    });

    provider.on("authenticationFailed", ({ reason }) => {
        console.error("Collaboration authentication failed:", reason);
    });

    return provider;
}
