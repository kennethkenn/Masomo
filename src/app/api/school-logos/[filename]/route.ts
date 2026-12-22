import { readFile } from "node:fs/promises";
import path from "node:path";

const LOGO_DIRECTORY = path.join(process.cwd(), "uploads", "school-logos");
const TYPES: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    webp: "image/webp",
};

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ filename: string }> },
) {
    const { filename } = await params;
    const extension = filename.split(".").at(-1)?.toLowerCase();
    const contentType = extension ? TYPES[extension] : undefined;
    if (!contentType || !/^[\da-f-]+\.(png|jpg|webp)$/i.test(filename)) {
        return new Response("Not found", { status: 404 });
    }

    try {
        const image = await readFile(path.join(LOGO_DIRECTORY, filename));
        return new Response(image, {
            headers: {
                "Content-Type": contentType,
                "Cache-Control": "public, max-age=31536000, immutable",
                "X-Content-Type-Options": "nosniff",
            },
        });
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return new Response("Not found", { status: 404 });
        }
        console.error("Could not read school logo", error);
        return new Response("Unable to load image", { status: 500 });
    }
}
