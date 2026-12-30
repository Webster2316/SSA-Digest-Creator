import { useEffect } from "react";
import { createCollaborationProvider } from "./collaboration";

export default function CollaborationTest() {
    useEffect(() => {
        const provider = createCollaborationProvider("weekly-digest-test");

        return () => {
            provider.destroy();
        };
    }, []);

    return (
        <div className="p-3">
            Collaboration connection test. Check your browser console.
        </div>
        
    );
} 