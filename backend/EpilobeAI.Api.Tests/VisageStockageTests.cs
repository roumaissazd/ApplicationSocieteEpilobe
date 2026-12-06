using EpilobeAI.Api.Services;

namespace EpilobeAI.Api.Tests;

public class VisageStockageTests
{
    [Fact]
    public void DetecterFormat_ReconnaitUnJpeg()
    {
        var resultat = VisageStockage.DetecterFormat(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 });
        Assert.Equal((".jpg", "image/jpeg"), resultat);
    }

    [Fact]
    public void DetecterFormat_ReconnaitUnPng()
    {
        var resultat = VisageStockage.DetecterFormat(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00 });
        Assert.Equal((".png", "image/png"), resultat);
    }

    [Fact]
    public void DetecterFormat_ReconnaitUnWebp()
    {
        var octets = "RIFF????WEBP"u8.ToArray();
        var resultat = VisageStockage.DetecterFormat(octets);
        Assert.Equal((".webp", "image/webp"), resultat);
    }

    [Theory]
    [InlineData(new byte[] { 0x00, 0x01, 0x02 })]
    [InlineData(new byte[] { })]
    [InlineData(new byte[] { 0xFF, 0xD8 })]
    public void DetecterFormat_RenvoieNullPourUnFormatInconnuOuTropCourt(byte[] octets)
    {
        Assert.Null(VisageStockage.DetecterFormat(octets));
    }
}
