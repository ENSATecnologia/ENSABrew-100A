package br.com.ensa.brew;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** The serial port of the equipment holds 64 characters while the program is busy: a whole recipe at once would lose some. */
final class Pieces {
    static final int SIZE = 48;
    static final long PAUSE = 15;

    private Pieces() {}

    static List<byte[]> of(String text) {
        byte[] bytes = text.getBytes(StandardCharsets.US_ASCII);
        List<byte[]> pieces = new ArrayList<>();
        for (int start = 0; start < bytes.length; start += SIZE) pieces.add(Arrays.copyOfRange(bytes, start, Math.min(bytes.length, start + SIZE)));
        return pieces;
    }
}
