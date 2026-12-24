package com.usefgamal.fitnessos.label;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Point;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

/**
 * Reads the words in a photo of a food label, on the phone (ML Kit, with its
 * model inside the APK, so no download and no internet). It reads Latin
 * letters and the digits 0-9; Arabic script is not supported by ML Kit.
 *
 * The photo comes in as a base64 JPEG, is not written to a file here, and
 * only the words with their places go back. What they mean is worked out in
 * mobile/src/lib/foodLabel.js.
 */
@CapacitorPlugin(name = "LabelReader")
public class LabelReaderPlugin extends Plugin {
    private TextRecognizer reader;

    @PluginMethod
    public void read(PluginCall call) {
        String image = call.getString("image");
        if (image == null || image.isEmpty()) { call.reject("no image"); return; }
        Bitmap photo;
        try {
            byte[] bytes = Base64.decode(image, Base64.DEFAULT);
            photo = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException | OutOfMemoryError e) {
            photo = null;
        }
        if (photo == null) { call.reject("unreadable image"); return; }
        try {
            if (reader == null) reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            reader.process(InputImage.fromBitmap(photo, 0))
                .addOnSuccessListener(text -> call.resolve(new JSObject().put("words", words(text))))
                .addOnFailureListener(e -> call.reject("could not read"));
        } catch (RuntimeException | LinkageError e) {
            call.reject("no reader");
        }
    }

    /** Each word with the middle of its left and right edge, and its height. */
    private static JSArray words(Text text) {
        JSArray out = new JSArray();
        for (Text.TextBlock block : text.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                for (Text.Element word : line.getElements()) {
                    // Clockwise from the top left of the word itself, so a turned photo keeps its direction.
                    Point[] c = word.getCornerPoints();
                    if (c == null || c.length < 4) continue;
                    JSObject o = new JSObject();
                    o.put("t", word.getText());
                    o.put("x0", (c[0].x + c[3].x) / 2.0);
                    o.put("y0", (c[0].y + c[3].y) / 2.0);
                    o.put("x1", (c[1].x + c[2].x) / 2.0);
                    o.put("y1", (c[1].y + c[2].y) / 2.0);
                    o.put("h", Math.hypot(c[3].x - c[0].x, c[3].y - c[0].y));
                    out.put(o);
                }
            }
        }
        return out;
    }

    @Override
    protected void handleOnDestroy() {
        if (reader != null) reader.close();
        reader = null;
    }
}
