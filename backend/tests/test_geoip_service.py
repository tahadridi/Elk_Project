from app.services import geoip_service as geoip_module
from app.services.geoip_service import GeoIPService


class FakeCountry:
    iso_code = "TN"
    name = "Tunisia"


class FakeCity:
    name = "Tunis"


class FakeLocation:
    latitude = 36.8
    longitude = 10.1


class FakeResponse:
    country = FakeCountry()
    city = FakeCity()
    location = FakeLocation()


class FakeCityReader:
    def metadata(self):
        return type("Metadata", (), {"database_type": "GeoLite2-City"})()

    def city(self, _ip):
        return FakeResponse()

    def country(self, _ip):
        raise AssertionError("The country method must not be used with a City database")

    def close(self):
        return None


def test_city_database_uses_city_lookup(monkeypatch):
    monkeypatch.setattr(geoip_module, "Reader", lambda _path: FakeCityReader())

    service = GeoIPService(db_path="GeoLite2-City.mmdb")
    result = service.lookup("196.203.0.1")

    assert result == {
        "country": "TN",
        "country_name": "Tunisia",
        "city_name": "Tunis",
        "location": {"lat": 36.8, "lon": 10.1},
        "is_private": False,
    }
